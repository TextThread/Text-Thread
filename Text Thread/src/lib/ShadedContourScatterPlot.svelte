<script lang="ts">
  // TopoDocMap with pan & zoom — value-shaded topographic document map
  // (Zhang et al., IEEE TVCG 2023, Fig. 4c style), now rendered as a zoomable
  // "map": drag to pan, scroll/pinch to zoom, double-click to zoom in.
  // Positions are generated automatically via the DCM fused distance matrix +
  // classical MDS (docs and themes embedded together).
  //
  // Zoom strategy: the value field is gridded in world coordinates and
  // iso-contoured as SVG vectors, so bands stay crisp under any transform.
  // When the user settles on a zoom level, the grid is re-rasterized at a
  // finer resolution matched to the zoom factor (debounced), keeping contours
  // detailed without recomputing every frame.

  import { contours } from 'd3-contour';
  import { geoPath } from 'd3-geo';
  import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
  import { select } from 'd3-selection';
  import { onMount } from 'svelte';
  import type { Document, Theme } from '../types';

  const PALETTE = ['#6d4aff', '#00a6a0', '#e2574c', '#d98e04', '#3b7dd8', '#b04ac7'];
  const MAX_CELLS = 600_000;

  let {
    documents,
    themes,
    width = 720,
    height = 480,
    /** Base grid cell size in world px; refined up on zoom. */
    cell = 5,
    /** Minimum grid cell allowed after zoom refinement. */
    minCell = 0.8,
    /** Base kernel sigma as a fraction of min(width, height). */
    bandwidth = 0.09,
    /** Number of iso-levels per theme. */
    levels = 7,
    /** Adapt kernel size to local point density (AKDE-flavored). */
    adaptive = true,
    /** Opacity of each iso-band; bands blend with mix-blend-mode: multiply. */
    bandOpacity = 0.32,
    showStrokes = true,
    pointColor = '#2b2740',
    pointRadius = 3.2,
    maxZoom = 12,
    onSelectDoc,
  }: {
    documents: Document[];
    themes: Theme[];
    width?: number;
    height?: number;
    cell?: number;
    minCell?: number;
    bandwidth?: number;
    levels?: number;
    adaptive?: boolean;
    bandOpacity?: number;
    showStrokes?: boolean;
    pointColor?: string;
    pointRadius?: number;
    maxZoom?: number;
    onSelectDoc?: (d: Document) => void;
  } = $props();

  // ---------- math helpers ----------

  const DARK_TARGET = [18, 16, 28];
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  function shade(hex: string, t: number): string {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const mix = (c: number, i: number) => Math.round(c + (DARK_TARGET[i] - c) * t);
    return `rgb(${mix(r, 0)},${mix(g, 1)},${mix(b, 2)})`;
  }

  function median(arr: number[]): number {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)] || 1;
  }

  function pearson(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    if (!n) return 0;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let sa = 0, sb = 0, sab = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - ma, db = b[i] - mb;
      sa += da * da; sb += db * db; sab += da * db;
    }
    const denom = Math.sqrt(sa * sb);
    return denom > 1e-12 ? sab / denom : 0;
  }

  function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
    const n = input.length;
    const A = input.map((r) => [...r]);
    const V: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
    );
    for (let sweep = 0; sweep < 60; sweep++) {
      let off = 0;
      for (let p = 0; p < n - 1; p++)
        for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
      if (off < 1e-12) break;
      for (let p = 0; p < n - 1; p++) {
        for (let q = p + 1; q < n; q++) {
          const apq = A[p][q];
          if (Math.abs(apq) < 1e-14) continue;
          const theta = (A[q][q] - A[p][p]) / (2 * apq);
          const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          const c = 1 / Math.sqrt(t * t + 1);
          const s = t * c;
          for (let i = 0; i < n; i++) {
            const aip = A[i][p], aiq = A[i][q];
            A[i][p] = c * aip - s * aiq;
            A[i][q] = s * aip + c * aiq;
          }
          for (let i = 0; i < n; i++) {
            const api = A[p][i], aqi = A[q][i];
            A[p][i] = c * api - s * aqi;
            A[q][i] = s * api + c * aqi;
          }
          for (let i = 0; i < n; i++) {
            const vip = V[i][p], viq = V[i][q];
            V[i][p] = c * vip - s * viq;
            V[i][q] = s * vip + c * viq;
          }
        }
      }
    }
    return { values: A.map((r, i) => r[i]), vectors: V };
  }

  // ---------- 1. normalized score matrix ----------

  const normScores = $derived.by(() => {
    const nD = documents.length;
    const cols = themes.map((t) => t.index);
    const out: number[][] = Array.from({ length: nD }, () => []);
    if (!nD) return out;
    const lo: number[] = Array(cols.length).fill(Infinity);
    const hi: number[] = Array(cols.length).fill(-Infinity);
    for (let i = 0; i < nD; i++) {
      for (let c = 0; c < cols.length; c++) {
        const v = documents[i].themeScores[cols[c]] ?? 0;
        lo[c] = Math.min(lo[c], v);
        hi[c] = Math.max(hi[c], v);
      }
    }
    for (let i = 0; i < nD; i++) {
      for (let c = 0; c < cols.length; c++) {
        const span = hi[c] - lo[c];
        out[i][c] = span > 1e-9 ? (documents[i].themeScores[cols[c]] - lo[c]) / span : 0.5;
      }
    }
    return out;
  });

  // ---------- 2. fused distance matrix (docs + themes) ----------

  const fusedDist = $derived.by(() => {
    const nD = documents.length;
    const nT = themes.length;
    const N = nD + nT;
    const D: number[][] = Array.from({ length: N }, () => Array(N).fill(0));
    if (!N) return D;
    for (let i = 0; i < nD; i++) {
      for (let j = i + 1; j < nD; j++) {
        let s = 0;
        const si = normScores[i], sj = normScores[j];
        for (let c = 0; c < nT; c++) {
          const d = si[c] - sj[c];
          s += d * d;
        }
        D[i][j] = D[j][i] = Math.sqrt(s / Math.max(1, nT));
      }
    }
    for (let a = 0; a < nT; a++) {
      for (let b = a + 1; b < nT; b++) {
        const colA = normScores.map((r) => r[a]);
        const colB = normScores.map((r) => r[b]);
        D[nD + a][nD + b] = D[nD + b][nD + a] = clamp(1 - pearson(colA, colB), 0, 2);
      }
    }
    for (let i = 0; i < nD; i++) {
      for (let a = 0; a < nT; a++) {
        D[i][nD + a] = D[nD + a][i] = clamp(1 - normScores[i][a], 0, 2);
      }
    }
    return D;
  });

  // ---------- 3. classical MDS embedding ----------

  const embedded = $derived.by(() => {
    const D = fusedDist;
    const N = D.length;
    if (N < 3) {
      return {
        docs: Array.from({ length: documents.length }, () => [0, 0] as [number, number]),
        themes: Array.from({ length: themes.length }, () => [0, 0] as [number, number]),
      };
    }
    const J = Array.from({ length: N }, () => Array(N).fill(0));
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) J[i][j] = (i === j ? 1 : 0) - 1 / N;
    const D2 = D.map((r) => r.map((d) => d * d));
    const B: number[][] = Array.from({ length: N }, () => Array(N).fill(0));
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        let s = 0;
        for (let k = 0; k < N; k++) s += J[i][k] * D2[k][j];
        B[i][j] = -0.5 * s;
      }
    }
    const { values, vectors } = jacobiEigen(B);
    const order = values.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
    const [l1, i1] = order[0] ?? [0, 0];
    const [l2, i2] = order[1] ?? [0, 0];
    const coords: [number, number][] = vectors.map((col) => [
      Math.sqrt(Math.max(l1, 0)) * col[i1],
      Math.sqrt(Math.max(l2, 0)) * col[i2],
    ]);
    const nD = documents.length;
    return { docs: coords.slice(0, nD), themes: coords.slice(nD) };
  });

  // ---------- 4. fit to world (= base viewport) coordinates ----------

  const PAD = 18;
  const fit = $derived.by(() => {
    const all = [...embedded.docs, ...embedded.themes];
    if (!all.length) return { pt: (p: [number, number]) => p, bw: 30 };
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of all) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const sx = x1 - x0 < 1e-9 ? 1 : (width - 2 * PAD) / (x1 - x0);
    const sy = y1 - y0 < 1e-9 ? 1 : (height - 2 * PAD) / (y1 - y0);
    const s = Math.min(sx, sy);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pt = ([x, y]: [number, number]): [number, number] => [
      width / 2 + (x - cx) * s,
      height / 2 + (y - cy) * s,
    ];
    return { pt, bw: bandwidth * Math.min(width, height) };
  });

  const docPix = $derived(embedded.docs.map((c) => fit.pt(c)));
  const themePix = $derived(embedded.themes.map((c) => fit.pt(c)));

  // ---------- 5. series / legend ----------

  const series = $derived(
    themes.map((t, a) => ({
      key: t.id,
      label: t.themeName,
      color: PALETTE[a % PALETTE.length],
      values: normScores.map((row) => row[a]),
    }))
  );

  let hidden = $state<string[]>([]);
  const visibleSeries = $derived(series.filter((s) => !hidden.includes(s.key)));
  function toggleSeries(key: string) {
    hidden = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
  }

  // ---------- 6. pan / zoom ----------

  let svgEl: SVGSVGElement | undefined = $state();
  let zb: ZoomBehavior<SVGSVGElement, unknown> | undefined = $state();
  let view = $state({ k: 1, x: 0, y: 0 });

  onMount(() => {
    const sel = select(svgEl!);
    zb = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, maxZoom])
      // constrain panning to the content rectangle
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .on('zoom', (e: any) => {
        const t = e.transform;
        view = { k: t.k, x: t.x, y: t.y };
      });
    sel.call(zb);
    return () => sel.on('.zoom', null);
  });

  function resetView() {
    if (svgEl) select(svgEl).transition?.duration?.(0);
    if (svgEl) select(svgEl).call(zb!.transform, zoomIdentity);
    view = { k: 1, x: 0, y: 0 };
  }

  // Debounced grid refinement matched to the current zoom level
  let effCell = $state(cell);
  $effect(() => {
    const k = view.k;
    const pending = setTimeout(() => {
      effCell = clamp(cell / k, minCell, cell);
    }, 280);
    return () => clearTimeout(pending);
  });

  // ---------- 7. adaptive kernels (world units) ----------

  const sigmas = $derived.by(() => {
    const pts = docPix;
    const n = pts.length;
    const base = fit.bw;
    if (!adaptive || n < 4) return pts.map(() => base);
    const k = Math.min(8, n - 1);
    const dAvg = pts.map(([x, y], i) => {
      const d: number[] = [];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        d.push(Math.hypot(pts[j][0] - x, pts[j][1] - y));
      }
      d.sort((a, b) => a - b);
      return d.slice(0, k).reduce((a, b) => a + b, 0) / k;
    });
    const med = median(dAvg);
    return dAvg.map((d) => clamp(base * (d / med), base * 0.4, base * 1.8));
  });

  // ---------- 8. contour bands over the (refined) world grid ----------

  const bandGroups = $derived.by(() => {
    const pts = docPix;
    if (!pts.length || !visibleSeries.length) return [];

    // honor the global cell budget: coarsen if zoomed into a huge grid
    let c = effCell;
    const guard = () => {
      const nxg = Math.ceil(width / c), nyg = Math.ceil(height / c);
      if (nxg * nyg > MAX_CELLS) c *= Math.sqrt((nxg * nyg) / MAX_CELLS);
    };
    guard(); guard();

    const nx = Math.max(2, Math.ceil(width / c));
    const ny = Math.max(2, Math.ceil(height / c));
    const pg = geoPath();

    return visibleSeries.map((s) => {
      const vals = s.values;
      const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);

      const field = new Float64Array(nx * ny);
      const radii = sigmas.map((sg) => 3 * sg);
      const maxR = Math.max(...radii, 1);
      for (let gy = 0; gy < ny; gy++) {
        const py = (gy + 0.5) * c;
        for (let gx = 0; gx < nx; gx++) {
          const px = (gx + 0.5) * c;
          let num = 0, den = 0;
          for (let i = 0; i < pts.length; i++) {
            const dx = pts[i][0] - px;
            if (dx > maxR || dx < -maxR) continue;
            const dy = pts[i][1] - py;
            if (dy > maxR || dy < -maxR) continue;
            const d2 = dx * dx + dy * dy;
            if (d2 > radii[i] * radii[i]) continue;
            const w = Math.exp(-d2 / (2 * sigmas[i] * sigmas[i]));
            num += w * vals[i];
            den += w;
          }
          field[gy * nx + gx] = den > 1e-6 ? num / den : mean;
        }
      }

      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < field.length; i++) {
        if (field[i] < lo) lo = field[i];
        if (field[i] > hi) hi = field[i];
      }
      if (hi - lo < 1e-9) return { series: s, bands: [] as { d: string; fill: string }[] };

      const step = (hi - lo) / (levels + 1);
      const th: number[] = [];
      for (let i = 1; i <= levels; i++) {
        const v = lo + i * step;
        if (v > lo && v < hi) th.push(v);
      }
      const uniq = [...new Set(th)];
      if (!uniq.length) return { series: s, bands: [] as { d: string; fill: string }[] };

      const cs = contours().size([nx, ny]).thresholds(uniq)(field);
      return {
        series: s,
        bands: cs.map((ct: any, i: any) => ({
          d: pg(ct) ?? '',
          fill: shade(s.color, (i + 1) / (cs.length + 1)),
        })),
      };
    });
  });

  // ---------- 9. hover / selection (in world coords via inverse transform) ----------

  let hoverIdx: number | null = $state(null);
  let hoverTheme: number | null = $state(null);
  let mouse: { x: number; y: number } | null = $state(null);
  let downAt: { x: number; y: number } | null = null;

  function toWorld(mx: number, my: number): [number, number] {
    return [(mx - view.x) / view.k, (my - view.y) / view.k];
  }

  function onMove(e: MouseEvent) {
    if (!svgEl || !documents.length) return;
    const r = svgEl.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (width / r.width);
    const my = (e.clientY - r.top) * (height / r.height);
    mouse = { x: mx, y: my };
    const [wx, wy] = toWorld(mx, my);
    const snap = 20 / view.k; // world-unit snap radius ~ constant screen px
    const snap2 = snap * snap;
    let best = -1, bestD = snap2;
    for (let i = 0; i < docPix.length; i++) {
      const d = (docPix[i][0] - wx) ** 2 + (docPix[i][1] - wy) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    hoverIdx = best >= 0 ? best : null;
    if (hoverIdx === null) {
      let bt = -1, btd = snap2;
      for (let a = 0; a < themePix.length; a++) {
        const d = (themePix[a][0] - wx) ** 2 + (themePix[a][1] - wy) ** 2;
        if (d < btd) { btd = d; bt = a; }
      }
      hoverTheme = bt >= 0 ? bt : null;
    } else {
      hoverTheme = null;
    }
  }

  function onDown(e: MouseEvent) {
    downAt = { x: e.clientX, y: e.clientY };
  }

  function onUp(e: MouseEvent) {
    // only treat as a click (not a drag) if the pointer barely moved
    const isClick =
      downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5;
    downAt = null;
    if (isClick && hoverIdx !== null && onSelectDoc) onSelectDoc(documents[hoverIdx]);
  }

  const fmtDate = (d: Date) =>
    d instanceof Date && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
  const fmtScore = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));
</script>

<div class="topo-wrap" style="width:{width}px">
  <div class="canvas-frame">
    <svg
      bind:this={svgEl}
      {width}
      {height}
      viewBox="0 0 {width} {height}"
      role="img"
      aria-label="Zoomable value-shaded topographic document map"
      onmousemove={onMove}
      onmousedown={onDown}
      onmouseup={onUp}
      onmouseleave={() => { hoverIdx = null; hoverTheme = null; mouse = null; downAt = null; }}
    >
      <!-- everything below lives in world coordinates -->
      <g transform="translate({view.x},{view.y}) scale({view.k})">
        {#each bandGroups as g (g.series.key)}
          <g transform="scale({effCell})" style="mix-blend-mode: multiply">
            {#each g.bands as b, i (i)}
              <path
                d={b.d}
                fill={b.fill}
                fill-opacity={bandOpacity}
                stroke={showStrokes ? b.fill : 'none'}
                stroke-opacity={showStrokes ? 0.45 : 0}
                stroke-width="1"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </g>
        {/each}

        {#each documents as _, i}
          <circle
            cx={docPix[i]?.[0]}
            cy={docPix[i]?.[1]}
            r={pointRadius / view.k}
            fill={hoverIdx === i ? '#6d4aff' : pointColor}
          >
            <title>{documents[i].title}</title>
          </circle>
        {/each}

        {#each themes as t, a}
          {#if themePix[a]}
            <g class:hot={hoverTheme === a} class="theme-node">
              <path
                d="M {themePix[a][0]} {themePix[a][1] - 6}
                   L {themePix[a][0] + 6} {themePix[a][1]}
                   L {themePix[a][0]} {themePix[a][1] + 6}
                   L {themePix[a][0] - 6} {themePix[a][1]} Z"
                fill={series[a]?.color}
                stroke="#fff"
                stroke-width="1.5"
              />
              <text
                x={themePix[a][0] + 10}
                y={themePix[a][1] + 4}
                font-size={11 / view.k}
              >{t.themeName}</text>
            </g>
          {/if}
        {/each}
      </g>
    </svg>

    <div class="hud">
      <span class="zoom-indicator">{view.k.toFixed(1)}×</span>
      <button class="hud-btn" onclick={resetView} title="Reset view">⤢ Reset</button>
    </div>
  </div>

  <div class="legend">
    {#each series as s (s.key)}
      <button
        class="chip"
        class:off={hidden.includes(s.key)}
        onclick={() => toggleSeries(s.key)}
        style="--c:{s.color}"
      >
        <span class="swatch"></span>{s.label}
      </button>
    {/each}
  </div>

  {#if hoverIdx !== null && documents[hoverIdx] && mouse}
    {@const doc = documents[hoverIdx]}
    <div
      class="tooltip"
      style="left:{clamp(mouse.x + 12, 4, width - 170)}px; top:{Math.max(mouse.y - 10, 4)}px"
    >
      <strong>{doc.title}</strong>
      <div class="meta">{fmtDate(doc.date)}</div>
      {#each themes as t, a}
        {#if doc.themeScores[t.index] !== undefined}
          <div><span style="color:{series[a]?.color}">●</span> {t.themeName}: {fmtScore(doc.themeScores[t.index])}</div>
        {/if}
      {/each}
    </div>
  {:else if hoverTheme !== null && themes[hoverTheme] && mouse}
    <div
      class="tooltip"
      style="left:{clamp(mouse.x + 12, 4, width - 170)}px; top:{Math.max(mouse.y - 10, 4)}px"
    >
      <strong>Theme: {themes[hoverTheme].themeName}</strong>
    </div>
  {/if}
</div>

<style>
  .topo-wrap {
    position: relative;
    display: inline-block;
    font-family: ui-sans-serif, system-ui, sans-serif;
    color: #1f1b33;
  }

  .canvas-frame {
    position: relative;
  }

  svg {
    display: block;
    background: #fdfdff;
    border: 1px solid #ecebf5;
    border-radius: 12px;
    cursor: grab;
    touch-action: none; /* let d3-zoom handle touch gestures */
  }

  svg:active {
    cursor: grabbing;
  }

  circle,
  .theme-node {
    pointer-events: all;
  }

  circle {
    transition: r 0.08s ease;
  }

  .theme-node text {
    font-weight: 600;
    fill: #1f1b33;
    paint-order: stroke;
    stroke: #fdfdff;
    stroke-width: 3px;
  }

  .theme-node.hot text {
    fill: #6d4aff;
  }

  .hud {
    position: absolute;
    right: 10px;
    top: 10px;
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .zoom-indicator {
    font-size: 11px;
    color: #8a84a3;
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid #ecebf5;
    border-radius: 999px;
    padding: 3px 8px;
  }

  .hud-btn {
    font-size: 11px;
    color: #1f1b33;
    background: rgba(255, 255, 255, 0.9);
    border: 1px solid #ecebf5;
    border-radius: 999px;
    padding: 3px 10px;
    cursor: pointer;
  }

  .hud-btn:hover {
    border-color: #6d4aff;
    color: #6d4aff;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  .chip {
    --c: #999;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    padding: 4px 10px;
    border: 1px solid #ecebf5;
    border-radius: 999px;
    background: #fff;
    cursor: pointer;
    color: #1f1b33;
  }

  .chip.off {
    opacity: 0.35;
    text-decoration: line-through;
  }

  .swatch {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: linear-gradient(135deg, var(--c), #221d33);
  }

  .tooltip {
    position: absolute;
    pointer-events: none;
    background: #221d33;
    color: #fff;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.5;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
    white-space: nowrap;
  }

  .tooltip .meta {
    color: #b9b4cc;
    margin-bottom: 2px;
  }
</style>
