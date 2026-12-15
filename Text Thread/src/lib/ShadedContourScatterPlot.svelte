<script lang="ts">
  // TopoDocMap v3 — map-style pan/zoom, restructured data model:
  //
  //   • THEMES are anchor nodes that define the topography. Each theme has its
  //     own value-shaded iso-contour field (Zhang et al., TVCG 2023 style).
  //   • DOCUMENTS are the scatter points. Their position is derived from
  //     their theme scores: each doc is placed at the barycenter of the theme
  //     anchors, weighted by its (normalized, optionally sharpened) scores —
  //     docs that score high in a theme gravitate toward that theme's anchor.
  //
  // Theme anchors themselves are laid out via classical MDS on theme-theme
  // dissimilarity (1 − Pearson correlation of the score columns), so related
  // themes sit close together.
  //
  // Interaction: drag to pan, wheel/pinch to zoom, +/− buttons and Reset
  // in the corner, double-click to zoom in. Field grids refine on zoom.

  import { contours } from 'd3-contour';
  import { geoPath } from 'd3-geo';
  import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
  import { select } from 'd3-selection';
  import { onMount, untrack } from 'svelte';
  import type { Size, ListItem } from '../types';
  import { themes } from '../state-data.svelte'
  import { themeColor } from './theme-colors';

  const MAX_CELLS = 600_000;
  const ZOOM_FACTOR = 1.4;
  const DENSITY_EPS = 0.25;

  let {
    size = $bindable({ width: 720, height: 480 }),
    /** Grid cell size in world px; refined up on zoom. */
    cell = 5,
    /** Minimum grid cell allowed after zoom refinement. */
    minCell = 0.8,
    /** Base kernel sigma as a fraction of min(width, height). */
    bandwidth = 0.09,
    /** Number of iso-levels per theme. */
    levels = 5,
    /** Normalized score above which a document counts as "in" a theme. */
    threshold = $bindable(0.75),
    /** World-px radius guaranteed around every above-threshold point. */
    //captureRadius = 10,
    //regionLevel = 0.5,
    /** Kernel mass (in "points' worth") required before a cell is trusted; paper's ε. */
    minSupport = 0.5,
    /** Adapt kernel size to local item density (AKDE-flavored). */
    adaptive = true,
    /** Opacity of each iso-band; bands blend with mix-blend-mode: multiply. */
    bandOpacity = 0.7,
    showStrokes = true,
    /** MDS update schedule (paper §4.1.1): 'M' all at once, 'VF' themes first, 'DF' docs first. */
    schedule = 'M',
    mdsIterations = 120,
    /** Stress weights for the doc–doc, doc–theme and theme–theme blocks of the composite matrix. */
    wDD = 1,
    wDV = 1,
    wVV = 1,
    /** Spread duplicate/close doc positions with a small deterministic offset. */
    jitter = true,
    pointColor = '#2b2740',
    pointRadius = 3.2,
    maxZoom = 12,
    selectableItems,
    onSelectItem,
    onHoverItem,
    highlightedItem,
    selectedItem,
    onLassoSelect,
    lassoItems = [],
    visibleIds,
  }: {
    size?: Size;
    cell?: number;
    minCell?: number;
    bandwidth?: number;
    levels?: number;
    threshold?: number;
    //captureRadius?: number;
    regionLevel?: number;
    adaptive?: boolean;
    bandOpacity?: number;
    showStrokes?: boolean;
    schedule?: 'M' | 'VF' | 'DF';
    mdsIterations?: number;
    wDD?: number;
    wDV?: number;
    wVV?: number;
    jitter?: boolean;
    pointColor?: string;
    pointRadius?: number;
    maxZoom?: number;
    selectableItems: ListItem[];
    onSelectItem: (d: ListItem) => void;
    onHoverItem?: (d: ListItem | undefined) => void;
    highlightedItem?: ListItem;
    selectedItem?: ListItem;
    onLassoSelect?: (items: ListItem[]) => void;
    lassoItems?: ListItem[];
    visibleIds?: Set<string | number>;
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

    // ---------- Data Context Map helpers (Cheng & Mueller, TVCG 2016) ----------

    function mulberry32(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Composite distance matrix CM (paper §3.2–3.3).
   * Indices 0..m-1 are documents, m..m+n-1 are themes.
   *   DD: Euclidean distance between score rows
   *   VV: 1 − Pearson correlation between score columns
   *   DV = VDᵀ: 1 − score ("significance distance")
   * Each block is then rescaled so all blocks have equal mean (Eq. 3).
   */
  function compositeDistances(S: number[][], m: number, n: number): Float32Array {
    const N = m + n;
    const CM = new Float32Array(N * N);
    let sDD = 0, sDV = 0, sVV = 0;

    for (let i = 0; i < m; i++) {
      for (let j = i + 1; j < m; j++) {
        let s = 0;
        for (let c = 0; c < n; c++) { const d = S[i][c] - S[j][c]; s += d * d; }
        const d = Math.sqrt(s);
        CM[i * N + j] = d; CM[j * N + i] = d;
        sDD += d;
      }
    }

    const cols = Array.from({ length: n }, (_, c) => S.map((r) => r[c]));
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const d = clamp(1 - pearson(cols[a], cols[b]), 0, 2);
        CM[(m + a) * N + (m + b)] = d; CM[(m + b) * N + (m + a)] = d;
        sVV += d;
      }
    }

    for (let i = 0; i < m; i++) {
      for (let c = 0; c < n; c++) {
        const d = 1 - S[i][c];
        CM[i * N + (m + c)] = d; CM[(m + c) * N + i] = d;
        sDV += d;
      }
    }

    // block order: [DD, DV/VD, VV]
    const means = [
      m > 1 ? sDD / ((m * (m - 1)) / 2) : 0,
      m && n ? sDV / (m * n) : 0,
      n > 1 ? sVV / ((n * (n - 1)) / 2) : 0,
    ];
    const mMax = Math.max(...means);
    const W = means.map((mu) => (mu > 1e-9 ? mMax / mu : 1));
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const d = CM[i * N + j] * W[(i >= m ? 1 : 0) + (j >= m ? 1 : 0)];
        CM[i * N + j] = d; CM[j * N + i] = d;
      }
    }
    return CM;
  }

  /**
   * Metric MDS by per-point stress majorization (Gauss–Seidel). Only `movable`
   * points among `active` are updated; all `active` points act as partners.
   * Huge inputs use random partner sampling, in the spirit of Glimmer's Random Set.
   */
  function refine(
    CM: Float32Array, X: Float64Array, N: number, m: number,
    active: number[], movable: (i: number) => boolean,
    blockW: [number, number, number], iters: number, rand: () => number
  ) {
    const movers = active.filter(movable);
    const A = active.length;
    const sampled = A > 1500;
    const cnt = sampled ? 300 : A;
    for (let it = 0; it < iters; it++) {
      for (const i of movers) {
        const xi = X[2 * i], yi = X[2 * i + 1];
        let sx = 0, sy = 0, sw = 0;
        for (let k = 0; k < cnt; k++) {
          const j = sampled ? active[(rand() * A) | 0] : active[k];
          if (j === i) continue;
          const w = blockW[(i >= m ? 1 : 0) + (j >= m ? 1 : 0)];
          if (w <= 0) continue;
          const dx = xi - X[2 * j], dy = yi - X[2 * j + 1];
          const t = CM[i * N + j] / Math.max(Math.hypot(dx, dy), 1e-6);
          sx += w * (X[2 * j] + dx * t);
          sy += w * (X[2 * j + 1] + dy * t);
          sw += w;
        }
        if (sw > 0) { X[2 * i] = sx / sw; X[2 * i + 1] = sy / sw; }
      }
    }
  }

  function hashId(id: unknown): number {
    if (typeof id === 'number' && Number.isFinite(id)) return Math.abs(id);
    let h = 2166136261;
    for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }

  /* function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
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

  /** Classical (Torgerson) MDS on a square dissimilarity matrix. */
  /*function classicalMDS(D: number[][]): [number, number][] {
    const N = D.length;
    if (N === 0) return [];
    if (N === 1) return [[0, 0]];
    const J = Array.from({ length: N }, (_, i) =>
      Array.from({ length: N }, (_, j) => (i === j ? 1 : 0) - 1 / N)
    );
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
    return vectors.map((col) => [
      Math.sqrt(Math.max(l1, 0)) * col[i1],
      Math.sqrt(Math.max(l2, 0)) * col[i2],
    ]);
  } */

  // ---------- 1. normalized score matrix (per theme, min-max to [0,1]) ----------

  const normScores = $derived.by(() => {
    const nD = selectableItems.length;
    const cols = themes.map((t) => t.index);
    const out: number[][] = Array.from({ length: nD }, () => []);
    if (!nD) return out;
    const lo: number[] = Array(cols.length).fill(Infinity);
    const hi: number[] = Array(cols.length).fill(-Infinity);
    for (let i = 0; i < nD; i++) {
      for (let c = 0; c < cols.length; c++) {
        const v = selectableItems[i].themeScores[cols[c]] ?? 0;
        lo[c] = Math.min(lo[c], v);
        hi[c] = Math.max(hi[c], v);
      }
    }
    for (let i = 0; i < nD; i++) {
      for (let c = 0; c < cols.length; c++) {
        const span = hi[c] - lo[c];
        out[i][c] = span > 1e-9 ? (selectableItems[i].themeScores[cols[c]] - lo[c]) / span : 0.5;
      }
    }
    return out;
  });

    // ---------- 2. Data Context Map layout (size-independent) ----------

    const layout = $derived.by(() => {
    const m = selectableItems.length;
    const n = themes.length;
    const N = m + n;
    const X = new Float64Array(2 * N);
    if (!N) return { X, m, n };

    const CM = compositeDistances(normScores, m, n);
    const rand = mulberry32(42); // seeded, so the layout is stable between runs
    for (let i = 0; i < 2 * N; i++) X[i] = rand() - 0.5;

    const all = Array.from({ length: N }, (_, i) => i);
    const docs = all.slice(0, m);
    const vars = all.slice(m);
    const bw: [number, number, number] = [wDD, wDV, wVV];

    if (schedule === 'VF') {
      refine(CM, X, N, m, vars, () => true, bw, mdsIterations, rand);
      refine(CM, X, N, m, all, (i) => i < m, bw, mdsIterations, rand);
    } else if (schedule === 'DF') {
      refine(CM, X, N, m, docs, () => true, bw, mdsIterations, rand);
      refine(CM, X, N, m, all, (i) => i >= m, bw, mdsIterations, rand);
    } else {
      refine(CM, X, N, m, all, () => true, bw, mdsIterations, rand);
    }
    return { X, m, n };
  });

  // ---------- 3. Fit to viewport (uniform scale keeps distances faithful) ----------

  const ANCHOR_PAD = 70;

  const fitted = $derived.by(() => {
    const { X, m, n } = layout;
    const N = m + n;
    const docs: [number, number][] = [];
    const ths: [number, number][] = [];
    if (!N) return { docs, ths };

    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < N; i++) {
      x0 = Math.min(x0, X[2 * i]); x1 = Math.max(x1, X[2 * i]);
      y0 = Math.min(y0, X[2 * i + 1]); y1 = Math.max(y1, X[2 * i + 1]);
    }
    const iw = size.width - 2 * ANCHOR_PAD;
    const ih = size.height - 2 * ANCHOR_PAD;
    const s = Math.min(iw / Math.max(x1 - x0, 1e-9), ih / Math.max(y1 - y0, 1e-9));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (let i = 0; i < N; i++) {
      const p: [number, number] = [
        size.width / 2 + (X[2 * i] - cx) * s,
        size.height / 2 + (X[2 * i + 1] - cy) * s,
      ];
      (i < m ? docs : ths).push(p);
    }
    return { docs, ths };
  });

  const themePix = $derived(fitted.ths);

  const docPix = $derived.by(() => {
    const pts = fitted.docs.map(([x, y]) => [x, y] as [number, number]);
    if (jitter) {
      const r = Math.min(size.width, size.height) * 0.006;
      for (let i = 0; i < pts.length; i++) {
        const h = hashId(selectableItems[i].id); // helper from earlier
        const ang = (((h * 2654435761) % 9973) / 9973) * Math.PI * 2;
        const rad = (((h * 40503) % 997) / 997) * r;
        pts[i] = [pts[i][0] + Math.cos(ang) * rad, pts[i][1] + Math.sin(ang) * rad];
      }
    }
    return pts;
  });

  // ---------- 4. series / legend ----------

  const series = $derived(
    themes.map((t, a) => ({
      key: t.id,
      label: t.themeName,
      color: themeColor(t.id),
      values: normScores.map((row) => row[a]),   // still used for layout-related work
      raw: selectableItems.map((it) => it.themeScores[t.index] ?? 0),
    }))
  );

  // Slider bounds come from the data, since raw scores may not be 0–1
  const scoreRange = $derived.by(() => {
    let lo = Infinity, hi = -Infinity;
    for (const s of series) {
      for (const v of s.raw) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    return lo <= hi ? { lo, hi } : { lo: 0, hi: 1 };
  });

/*   let hidden = $state<string[]>([]);
  const visibleSeries = $derived(series.filter((s) => !hidden.includes(s.key)));
  function toggleSeries(key: string) {
    hidden = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
  } */

  let hidden = $state<string[]>([]);
  const isVisible = (key: string) => !hidden.includes(key);

  const visibleSeries = $derived(series.filter((s) => !hidden.includes(s.key)));
    // A point is drawn (and hoverable/lassoable) if nothing is filtered or it's in the shown set.
  const isDocShown = (item: ListItem) => !visibleIds || visibleIds.has(item.id);

  function toggleSeries(key: string) {
    hidden = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
  }
  function showOnly(key: string) {
    hidden = series.filter((s) => s.key !== key).map((s) => s.key);
  }
  function showAll() {
    hidden = [];
  }

  /*
  let activeKey = $state<string | null>(null);

  // Falls back to the first theme until the user picks one
  const activeSeries = $derived(
    series.find((s) => s.key === activeKey) ?? series[0]
  );
  const visibleSeries = $derived(activeSeries ? [activeSeries] : []);

function selectSeries(key: string) {
  activeKey = key;
}*/

  // ---------- 5. pan / zoom ----------

  let svgEl: SVGSVGElement | undefined = $state();
  let zb: ZoomBehavior<SVGSVGElement, unknown> | undefined = $state();
  let view = $state({ k: 1, x: 0, y: 0 });

  onMount(() => {
    const sel = select(svgEl!);
    zb = d3zoom<SVGSVGElement, unknown>()
      .filter((e: any) => (e.type === 'wheel' || !e.shiftKey) && (!e.ctrlKey || e.type === 'wheel') && !e.button)
      .scaleExtent([1, maxZoom])
      .on('zoom', (e: any) => {
        const t = e.transform;
        view = { k: t.k, x: t.x, y: t.y };
      });

    sel.call(zb);
    sel.on('dblclick.zoom', (e:any) => {
      if (hoverIdx === null)
      {
        if (e.ctrlKey)
        {
          zoomBy(1 / ZOOM_FACTOR);
        }
        else
        {
          zoomBy(ZOOM_FACTOR);
        }
      }
    });
    
    return () => sel.on('.zoom', null);
  });

    // Keep d3-zoom's viewport and pan limits in sync with the pane's current size.
    $effect(() => {
    if (!zb || !svgEl) return;
    const w = size.width;
    const h = size.height;
    zb.extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]]);

    // re-clamp the current view to the new bounds; untrack so this doesn't re-trigger itself
    untrack(() => {
      select(svgEl!).call(zb!.transform, zoomIdentity.translate(view.x, view.y).scale(view.k));
    });
  });

  function zoomBy(factor: number) {
    if (!zb || !svgEl) return;
    select(svgEl).call(zb.scaleBy, factor);
  }

  function resetView() {
    if (!zb || !svgEl) return;
    select(svgEl).call(zb.transform, zoomIdentity);
    view = { k: 1, x: 0, y: 0 };
  }

  // Debounced grid refinement matched to the current zoom level
  let effCell = $derived(cell);
  $effect(() => {
    const k = view.k;
    const pending = setTimeout(() => {
      effCell = clamp(cell / k, minCell, cell);
    }, 280);
    return () => clearTimeout(pending);
  });

  // ---------- 6. adaptive kernels (world units, over item points) ----------

  const sigmas = $derived.by(() => {
    const pts = docPix;
    const n = pts.length;
    const base = bandwidth * Math.min(size.width, size.height);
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

  // ---------- 7. contour bands ----------
  // Each theme defines one value field: the theme's normalized scores at the
  // Item positions, kernel-interpolated, iso-contoured, and shade-
  // darkened by level (the paper's value-shaded topographic rendering).

  /* const bandGroups = $derived.by(() => {
    const pts = docPix;
    if (!pts.length || !visibleSeries.length) return [];

    let c = effCell;
    const guard = () => {
      const nxg = Math.ceil(size.width / c), nyg = Math.ceil(size.height / c);
      if (nxg * nyg > MAX_CELLS) c *= Math.sqrt((nxg * nyg) / MAX_CELLS);
    };
    guard(); guard();

    const nx = Math.max(2, Math.ceil(size.width / c));
    const ny = Math.max(2, Math.ceil(size.height / c));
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

      const cs = contours().size([nx, ny]).thresholds(uniq)(field as unknown as number[]);
      return {
        series: s,
        bands: cs.map((ct: any, i: any) => ({
          d: pg(ct) ?? '',
          fill: shade(s.color, (i + 1) / (cs.length + 1)),
        })),
      };
    });
  }); */

    // Expensive part: interpolated score field per theme. Independent of threshold.
  /*const fields = $derived.by(() => {
    const pts = docPix;
    if (!pts.length || !visibleSeries.length) return null;

    let c = effCell;
    const guard = () => {
      const nxg = Math.ceil(size.width / c), nyg = Math.ceil(size.height / c);
      if (nxg * nyg > MAX_CELLS) c *= Math.sqrt((nxg * nyg) / MAX_CELLS);
    }; 
    guard(); guard();

    const nx = Math.max(2, Math.ceil(size.width / c));
    const ny = Math.max(2, Math.ceil(size.height / c));
    const radii = sigmas.map((sg) => 3 * sg);
    const maxR = Math.max(...radii, 1);

    const items = visibleSeries.map((s) => {
      const vals = s.values;
      const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
      const field = new Float64Array(nx * ny);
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
      return { series: s, field };
    });

    return { nx, ny, c, items };
  });*/

  // Cheap part: capture discs + one iso-cut. Reruns on every slider tick.
  /*const bandGroups = $derived.by(() => {
    const pts = docPix;
    if (!pts.length || !visibleSeries.length) return [];

    let c = effCell;
    const guard = () => {
      const nxg = Math.ceil(size.width / c), nyg = Math.ceil(size.height / c);
      if (nxg * nyg > MAX_CELLS) c *= Math.sqrt((nxg * nyg) / MAX_CELLS);
    };
    guard(); guard();

    const nx = Math.max(2, Math.ceil(size.width / c));
    const ny = Math.max(2, Math.ceil(size.height / c));
    const pg = geoPath();

    return visibleSeries.map((s) => {
      const num = new Float64Array(nx * ny); // member weight
      const den = new Float64Array(nx * ny); // total weight

      for (let i = 0; i < pts.length; i++) {
        const member = s.raw[i] > threshold;
        const [px, py] = pts[i];
        const sg = sigmas[i];
        const R = 3 * sg;
        const gx0 = Math.max(0, Math.floor((px - R) / c - 0.5));
        const gx1 = Math.min(nx - 1, Math.ceil((px + R) / c - 0.5));
        const gy0 = Math.max(0, Math.floor((py - R) / c - 0.5));
        const gy1 = Math.min(ny - 1, Math.ceil((py + R) / c - 0.5));
        const inv = 1 / (2 * sg * sg);
        for (let gy = gy0; gy <= gy1; gy++) {
          const dy = (gy + 0.5) * c - py;
          for (let gx = gx0; gx <= gx1; gx++) {
            const dx = (gx + 0.5) * c - px;
            const w = Math.exp(-(dx * dx + dy * dy) * inv);
            const k = gy * nx + gx;
            den[k] += w;
            if (member) num[k] += w;
          }
        }
      }

      // Local member fraction; masked where there's too little data to trust (paper Eq. 10)
      const field = new Float64Array(nx * ny);
      for (let k = 0; k < field.length; k++) {
        field[k] = den[k] > DENSITY_EPS ? num[k] / den[k] : 0;
      }

      const cs = contours().size([nx, ny]).thresholds([regionLevel])(
        field as unknown as number[]
      );
      const d = cs[0] ? pg(cs[0]) ?? '' : '';
      return { series: s, bands: d ? [{ d, fill: shade(s.color, 0.25) }] : [] };
    });
  });*/

  const bandGroups = $derived.by(() => {
    const pts = docPix;
    if (!pts.length || !visibleSeries.length) return [];

    let c = effCell;
    const guard = () => {
      const nxg = Math.ceil(size.width / c), nyg = Math.ceil(size.height / c);
      if (nxg * nyg > MAX_CELLS) c *= Math.sqrt((nxg * nyg) / MAX_CELLS);
    };
    guard(); guard();

    const nx = Math.max(2, Math.ceil(size.width / c));
    const ny = Math.max(2, Math.ceil(size.height / c));
    const pg = geoPath();
    const lo = scoreRange.lo;

    const base = bandwidth * Math.min(size.width, size.height);
    const invBase = 1 / (2 * base * base);

    // Support mask (paper Eq. 10): fixed-bandwidth kernel mass, shared by all themes
    const support = new Float64Array(nx * ny);
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      const R = 3 * base;
      const gx0 = Math.max(0, Math.floor((px - R) / c - 0.5));
      const gx1 = Math.min(nx - 1, Math.ceil((px + R) / c - 0.5));
      const gy0 = Math.max(0, Math.floor((py - R) / c - 0.5));
      const gy1 = Math.min(ny - 1, Math.ceil((py + R) / c - 0.5));
      for (let gy = gy0; gy <= gy1; gy++) {
        const dy = (gy + 0.5) * c - py;
        for (let gx = gx0; gx <= gx1; gx++) {
          const dx = (gx + 0.5) * c - px;
          support[gy * nx + gx] += Math.exp(-(dx * dx + dy * dy) * invBase);
        }
      }
    }

    return visibleSeries.map((s) => {
      const num = new Float64Array(nx * ny);
      const den = new Float64Array(nx * ny);

      // Nadaraya–Watson value field with adaptive kernels (paper Eq. 9)
      for (let i = 0; i < pts.length; i++) {
        const [px, py] = pts[i];
        const sg = sigmas[i];
        const R = 3 * sg;
        const inv = 1 / (2 * sg * sg);
        const gx0 = Math.max(0, Math.floor((px - R) / c - 0.5));
        const gx1 = Math.min(nx - 1, Math.ceil((px + R) / c - 0.5));
        const gy0 = Math.max(0, Math.floor((py - R) / c - 0.5));
        const gy1 = Math.min(ny - 1, Math.ceil((py + R) / c - 0.5));
        for (let gy = gy0; gy <= gy1; gy++) {
          const dy = (gy + 0.5) * c - py;
          for (let gx = gx0; gx <= gx1; gx++) {
            const dx = (gx + 0.5) * c - px;
            const w = Math.exp(-(dx * dx + dy * dy) * inv);
            const k = gy * nx + gx;
            num[k] += w * s.raw[i];
            den[k] += w;
          }
        }
      }

      // Fade toward the minimum score where support is thin
      const field = new Float64Array(nx * ny);
      for (let k = 0; k < field.length; k++) {
        const v = den[k] > 1e-9 ? num[k] / den[k] : lo;
        const m = Math.min(1, support[k] / minSupport);
        field[k] = lo + (v - lo) * m;
      }

      // Peak of this theme's field; the ramp runs from `threshold` up to here
      let hi = -Infinity;
      for (let k = 0; k < field.length; k++) if (field[k] > hi) hi = field[k];
      if (!(hi > threshold)) return { series: s, bands: [] };

      const L = Math.max(1, levels);
      const th = Array.from({ length: L }, (_, k) => threshold + ((hi - threshold) * k) / L);

      // Per-band alpha so that L stacked bands reach exactly `bandOpacity`
      const alpha = 1 - Math.pow(1 - bandOpacity, 1 / L);

      const cs = contours().size([nx, ny]).thresholds(th)(field as unknown as number[]);
      return {
        series: s,
        bands: cs.map((ct: any, k: number) => ({
          d: pg(ct) ?? '',
          alpha,
          fill: shade(s.color, 0.4 * (k / L)),
        })),
      };
    });
  });
  // ---------- 8. hover / selection (world coords via inverse transform) ----------

  let hoverIdx: number | null = $state(null);

  let lasso: [number, number][] | null = $state(null);
  const lassoIds = $derived(new Set(lassoItems.map((i) => i.id)));

  // pointer position in the svg's own coordinate units (same math onMove uses)
  function toLocal(e: MouseEvent): [number, number] {
    const r = svgEl!.getBoundingClientRect();
    return [
      (e.clientX - r.left) * (size.width / r.width),
      (e.clientY - r.top) * (size.height / r.height),
    ];
  }

  // ray-casting point-in-polygon
  function pointInPolygon(px: number, py: number, poly: [number, number][]): boolean {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function finishLasso() {
    const poly = lasso ?? [];
    lasso = null;
    if (poly.length < 3) {
      onLassoSelect?.([]); // shift+click clears the lasso selection
      return;
    }
    // test in screen space: world coords -> screen via the current zoom transform
    const inside = selectableItems.filter((item, i) => {
      if (!isDocShown(item)) return false;
      const p = docPix[i];
      return p ? pointInPolygon(p[0] * view.k + view.x, p[1] * view.k + view.y, poly) : false;
    });
    onLassoSelect?.(inside);
  }
  
  $effect(() => {
  const item = hoverIdx === null ? undefined : selectableItems[hoverIdx];
  console.log('1 scatter:', item?.id, '| callback is', typeof onHoverItem);
  onHoverItem?.(item);
});
  
  let hoverTheme: number | null = $state(null);
  let mouse: { x: number; y: number } | null = $state(null);
  let downAt: { x: number; y: number } | null = null;

  function toWorld(mx: number, my: number): [number, number] {
    return [(mx - view.x) / view.k, (my - view.y) / view.k];
  }

  function onMove(e: MouseEvent) {
    if (!svgEl || !selectableItems.length) return;
    if (lasso) {
      const p = toLocal(e);
      const last = lasso[lasso.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 3) lasso.push(p);
      return;
    }
    const r = svgEl.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (size.width / r.width);
    const my = (e.clientY - r.top) * (size.height / r.height);
    mouse = { x: mx, y: my };
    const [wx, wy] = toWorld(mx, my);
    const snap = 20 / view.k;
    const snap2 = snap * snap;
    let best = -1, bestD = snap2;
    for (let i = 0; i < docPix.length; i++) {
      if (!isDocShown(selectableItems[i])) continue;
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
    if (e.shiftKey && svgEl) {
      e.preventDefault();
      hoverIdx = null;
      hoverTheme = null;
      lasso = [toLocal(e)];
      downAt = null;
      return;
    }
    downAt = { x: e.clientX, y: e.clientY };
  }

  function onUp(e: MouseEvent) {
    if (lasso) {
      finishLasso();
      return;
    }
    const isClick =
      downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5;
    downAt = null;
    if (isClick && hoverIdx !== null && onSelectItem) onSelectItem(selectableItems[hoverIdx]);
    else if (hoverTheme !== null) toggleSeries(themes[hoverTheme].id);
  }

  const fmtDate = (d: Date) =>
    d instanceof Date && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
  const fmtScore = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

  // Only dim when the selected item actually has a point on the plot.
  // Otherwise (e.g. it was filtered out) everything would dim for no reason.
  const selectedId = $derived(
    selectedItem && selectableItems.some((s) => s.id === selectedItem.id && isDocShown(s))
      ? selectedItem.id
      : undefined
  );

    // A point is drawn (and hoverable/lassoable) if nothing is filtered or it's in the checked set.
  
</script>

<div class="topo-wrap" style:width={`${size.width}px`} style:height={`${size.height}px`} >
  <div class="canvas-frame">
  
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <svg
      bind:this={svgEl}
      style:width={`${size.width}px`}
      style:height={`${size.height}px`}
      role="img"
      aria-label="Zoomable value-shaded topographic item map"
      onmousemove={onMove}
      onmousedown={onDown}
      onmouseup={onUp}
      onmouseleave={() => { hoverIdx = null; hoverTheme = null; mouse = null; downAt = null; lasso = null;}}
    >
      <g transform="translate({view.x},{view.y}) scale({view.k})">
        {#each bandGroups as g (g.series.key)}
          <g transform="scale({effCell})" style="mix-blend-mode: multiply">
            {#each g.bands as b, i (i)}
              <path
                d={b.d}
                fill={b.fill}
                fill-opacity={b.alpha}
                stroke={showStrokes && i === 0 ? b.fill : 'none'}
                stroke-opacity="0.6"
                stroke-width="1"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </g>
        {/each}

        <!-- ITEMS: the scatter points -->
        {#each selectableItems as item, i}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <circle
            cx={docPix[i]?.[0]}
            cy={docPix[i]?.[1]}
            r={hoverIdx === i || item.id === selectedId ? pointRadius * 1.5 / view.k : pointRadius / view.k}
            stroke={hoverIdx === i || item.id === selectedId ? pointColor: ''}
            stroke-width={2.5 / view.k}
            fill={hoverIdx === i || item.id === selectedId ? "white" : pointColor}
            opacity={(selectedId !== undefined || lassoIds.size > 0) && item.id !== selectedId && !lassoIds.has(item.id) ? 0.2 : 1}
            style="transition: opacity 0.12s"
            onclick={() => onSelectItem(item)}
            style:display={isDocShown(item) ? null : 'none'}
          >
            <title>{item.name}</title>
          </circle>
        {/each}

        <!-- highlighted point (from bar hover), drawn on top of everything -->
        {#if highlightedItem}
          {@const hi = selectableItems.findIndex((s) => s.id === highlightedItem.id)}
          {#if hi >= 0 && docPix[hi]}
            <circle
              cx={docPix[hi][0]}
              cy={docPix[hi][1]}
              r={(pointRadius * 1.5) / view.k}
              fill=white
              stroke="#2b2740"
              stroke-width={2.5 / view.k}
              pointer-events="none"
            />
          {/if}
        {/if}

        <!-- THEME NODES (add this) -->
<!--         {#each themes as t, a}
          {#if themePix[a]}
          <g transform="translate({themePix[a][0]},{themePix[a][1]})" opacity={isVisible(t.id) ? 1 : 0.3}>
              <circle
                r={5 / view.k}
                fill={series[a]?.color}
                stroke="#fff"
                stroke-width={1.5 / view.k}
                style="pointer-events: none"
              />
              <text
                x={8 / view.k}
                y={3 / view.k}
                font-size={11 / view.k}
                fill="#1f1b33"
                style="pointer-events: none"
              >{t.themeName}</text>
            </g>
          {/if}
        {/each}

      </g> -->
      {#if lasso && lasso.length > 1}
        <polygon
          points={lasso.map((p) => p.join(',')).join(' ')}
          fill="#6d4aff"
          fill-opacity="0.08"
          stroke="#6d4aff"
          stroke-width="1.5"
          stroke-dasharray="4 3"
          pointer-events="none"
        />
      {/if}
    </svg>

    <div class="hud">
      <button class="hud-btn" onclick={() => zoomBy(ZOOM_FACTOR)} title="Zoom in" aria-label="Zoom in">＋</button>
      <button class="hud-btn" onclick={() => zoomBy(1 / ZOOM_FACTOR)} title="Zoom out" aria-label="Zoom out">−</button>
      <button class="hud-btn" onclick={resetView} title="Reset view">⤢</button>
      <span class="zoom-indicator">{view.k.toFixed(1)}×</span>
    </div>

    <div class="bottom-controls">
      <label class="threshold">
        <span>Threshold</span>
        <input
          type="range"
          min={scoreRange.lo}
          max={scoreRange.hi}
          step={(scoreRange.hi - scoreRange.lo) / 100 || 0.01}
          bind:value={threshold}
        />
        <span class="threshold-value">{threshold.toFixed(2)}</span>
      </label>

      <div class="legend">
        <button class="chip" onclick={showAll}>All</button>
        {#each series as s (s.key)}
          <button
            class="chip"
            class:off={!isVisible(s.key)}
            onclick={() => toggleSeries(s.key)}
            ondblclick={() => showOnly(s.key)}
            title="Click to toggle, double-click to show only this theme"
            style="--c:{s.color}"
          >
            <span class="swatch"></span>{s.label}
          </button>
        {/each}
      </div>

    </div>

  </div>

  

  {#if hoverTheme !== null && themes[hoverTheme] && mouse}
    <div
      class="tooltip"
      style="left:{clamp(mouse.x + 12, 4, size.width - 170)}px; top:{Math.max(mouse.y - 10, 4)}px"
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
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    cursor: grab;
    touch-action: none; /* let d3-zoom handle touch gestures */
  }

  svg:active {
    cursor: grabbing;
  }

  circle {
    pointer-events: all;
  }

  .hud {
    position: absolute;
    right: 10px;
    top: 10px;
    display: flex;
    gap: 4px;
    align-items: center;
  }

  .zoom-indicator {
    font-size: 11px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 8px;
  }

  .hud-btn {
    font-size: 14px;
    line-height: 1;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 999px;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
  }

  .hud-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

    .bottom-controls {
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    pointer-events: none; /* empty space stays pannable */
  }

  .threshold {
    pointer-events: auto;
    align-self: flex-start;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 12px;
  }

  .threshold input[type='range'] {
    width: 140px;
    accent-color: #535353;
    cursor: pointer;
  }

  .threshold-value {
    min-width: 2.2em;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    /* remove position/left/bottom/right from the previous version */
  }


  .chip {
    pointer-events: auto;
    --c: #999;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    cursor: pointer;
  }

  .chip.off {
    opacity: 0.35;
    text-decoration: line-through;
  }

  .swatch {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: var(--c);
  }

  .tooltip {
    position: absolute;
    pointer-events: none;
    background: var(--bg);
    color: var(--text);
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
