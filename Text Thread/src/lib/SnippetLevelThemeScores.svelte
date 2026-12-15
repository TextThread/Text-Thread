<!--
  SnippetThemeChart.svelte — Svelte 5 (runes) + D3

  Layout (no title, no detail panel):
    [ theme labels ] [ narrow vertical score strip ] [ plot area ]

  Modes:
    - 2+ snippets: stacked small-multiples line rows, one per theme,
      all sharing an x-axis across the document's snippets (ordered
      by documentPosition). A vertical bar follows the cursor; the
      nearest snippet column (all themes) stays at full colour while
      every other dot/line fades. Scores for the hovered snippet
      appear in bordered bubbles beside each theme label.
    - 1 snippet: no hover. Each theme is a horizontal bar on a 0–1
      range, with subtle vertical gridlines at 0.25 / 0.5 / 0.75 / 1.
      Bars stretch to fill the frame height (thicker bars, not
      spread-out bars), separated by a couple of pixels.

  Themes are sorted alphabetically. Bubble cells have a fixed width
  so the chart never shifts when values appear/disappear. The SVG
  fills its cell via CSS (100% × 100%), so it resizes exactly as
  fast as the browser relayouts — measured values only drive the
  coordinate math.
-->

<script lang="ts">
    import { scaleLinear } from "d3-scale";
    import { line } from "d3-shape";
    import type { Theme, Snippet, Size, SelectableBase, Scored } from '../types'
    import { themes, snippets } from "../state-data.svelte";
    import { themeColor } from './theme-colors';

    interface PointMark {
      x: number;
      y: number;
      score: number; // NaN when the theme has no score for this snippet
      snippet: Scored;
    }

    interface Row {
      theme: Theme;
      t: number;
      pts: PointMark[];
      path: string;
    }

    interface Props {
      selectedItem: SelectableBase;
      size: Size;
    }

    let {
      selectedItem,
      size = $bindable({ height: 500, width: 300 })
    }: Props = $props();

    // ---- geometry ----------------------------------------------------------
    const MIN_ROW_H = 24;  // line-mode rows never collapse below this
    const PAD_Y = 8;       // vertical padding inside a line-mode row
    const DOT_R = 4;
    const INNER_PAD = 8;   // horizontal padding inside the plot
    const BAR_GAP = 3;     // couple of px between bars in bar mode
    const MIN_BAR_H = 4;   // bars never thinner than this
    const GRID_TICKS = [0.25, 0.5, 0.75, 1];

    // ---- state -------------------------------------------------------------
    let plotEl: HTMLElement | undefined = $state();
    let plotW = $state(280);
    let plotH = $state(140);
    let hover = $state<{ snappedIndex: number; cursorX: number } | undefined>(undefined);

    // ---- derived data ------------------------------------------------------
    // themes sorted alphabetically by name
    let orderedThemes = $derived(
      [...themes].sort((a, b) => a.themeName.localeCompare(b.themeName)),
    );
    const nThemes = $derived(Math.max(orderedThemes.length, 1));

    let orderedSnippets = $derived.by<Scored[]>(() => {
        if (selectedItem === undefined) return [];
        return snippets
            .filter((s) => s.documentId === selectedItem.documentId)
            .toSorted((a, b) => a.documentPosition - b.documentPosition)
    });

    const isBarMode = $derived(orderedSnippets.length === 1);
    const chartW = $derived(Math.max(plotW - 2 * INNER_PAD, 1));

    // BOTH modes stretch to fill the plot height. In bar mode the
    // extra height goes into thicker bars (barH = rowH - gap), not
    // into spacing between them.
    const rowH = $derived(Math.max((plotH - 1) / nThemes, MIN_ROW_H));
    const barH = $derived(Math.max(rowH - BAR_GAP, MIN_BAR_H));
    const totalH = $derived(rowH * orderedThemes.length + 1);

    $effect(() => {
        size.height = totalH;
        size.width = plotW;
    });

    // shared x-axis in line mode: snippet 0 → last, evenly spaced
    const xScale = $derived(
      scaleLinear<number, number>()
        .domain([0, Math.max(orderedSnippets.length - 1, 0)])
        .range([INNER_PAD, INNER_PAD + chartW]),
    );

    const rows: Row[] = $derived(
      orderedThemes.map((theme, t) => {
        const top = t * rowH;
        const yScale = scaleLinear<number, number>()
          .domain([0, 1])
          .range([top + rowH - PAD_Y, top + PAD_Y]);

        const pts: PointMark[] = orderedSnippets.map((s, i) => {
          const raw = (s as Snippet).themeScores?.[t];
          const score = typeof raw === "number" ? raw : NaN;
          return {
            x: xScale(i),
            y: Number.isNaN(score) ? NaN : yScale(Math.min(Math.max(score, 0), 1)),
            score,
            snippet: s,
          };
        });

        const scored = pts.filter((p) => !Number.isNaN(p.score));
        const path =
          scored.length > 1
            ? (line<PointMark>()
                .x((d: PointMark) => d.x)
                .y((d: PointMark) => d.y)(scored) ?? "")
            : "";

        return { theme, t, pts, path };
      }),
    );

    // the snippet whose scores show up in the strip
    const activeSnippet = $derived(
      isBarMode
        ? orderedSnippets[0]
        : hover
          ? orderedSnippets[hover.snappedIndex]
          : undefined,
    );

    // ---- hover: cursor-following bar + relative snapping --------------------
    function onMove(e: MouseEvent): void {
      if (orderedSnippets.length < 2) return;
      const rect = plotEl!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      if (mx < 0 || mx > plotW) { hover = undefined; return; }

      const step = chartW / Math.max(orderedSnippets.length - 1, 1);
      const idx = Math.round((mx - INNER_PAD) / step);
      hover = {
        snappedIndex: Math.min(Math.max(idx, 0), orderedSnippets.length - 1),
        cursorX: mx,
      };
    }

    // ---- responsive plot ----------------------------------------------------
    // Measured values feed the coordinate math only. The svg itself
    // is CSS-sized (100% x 100%), so it tracks the cell instantly.
    // No rAF batching: assignments are cheap and synchronous tracking
    // prevents grow-fast/shrink-slow asymmetry.
    $effect(() => {
        if (!plotEl) return;
        const ro = new ResizeObserver(([entry]) => {
            plotW = entry.contentRect.width;
            plotH = entry.contentRect.height;
        });
        ro.observe(plotEl);
        return () => ro.disconnect();
    });

    function scoreFor(snippet: Scored | undefined, t: number): number | undefined {
        if (!snippet) return undefined;
        const raw = (snippet as Snippet).themeScores?.[t];
        return typeof raw === "number" ? raw : undefined;
    }
  </script>

<div class="outer">
  <div class="labels">
    {#each orderedThemes as theme, t (theme.id)}
      <p class="row-label" style:--theme-color={themeColor(theme.id)} style:height={rowH + 'px'}>
        {theme.themeName}
      </p>
    {/each}
  </div>

  <!-- narrow vertical score strip: fixed-width bubble per theme,
       always rendered so the layout never shifts -->
  <div class="strip">
    {#each orderedThemes as theme, t (theme.id)}
      {@const score = scoreFor(activeSnippet, t)}
      <div class="strip-cell" style:height={rowH + 'px'} style:--theme-color={themeColor(theme.id)}>
        {#if score !== undefined}
          <span class="bubble">{score.toFixed(2)}</span>
        {:else if activeSnippet !== undefined}
          <span class="bubble">&mdash;</span>
        {:else}
          <span class="bubble bubble-empty" aria-hidden="true">&nbsp;</span>
        {/if}
      </div>
    {/each}
  </div>

  <!-- plot: svg fills the cell via CSS so it can't lag or push layout -->
  <div
    class="plot"
    bind:this={plotEl}
    onmousemove={onMove}
    onmouseleave={() => (hover = undefined)}
  >
    <svg role="img" aria-label="Theme scores per snippet">
      {#if isBarMode}
        <!-- subtle vertical gridlines for the 0–1 bar range -->
        {#each GRID_TICKS as tick (tick)}
          <line
            x1={INNER_PAD + tick * chartW}
            x2={INNER_PAD + tick * chartW}
            y1={0}
            y2={totalH - 1}
            class="grid"
          />
        {/each}

        <!-- one horizontal bar per theme; thickness fills the row -->
        {#each orderedThemes as theme, t (theme.id)}
          {@const score = scoreFor(orderedSnippets[0], t)}
          {#if score !== undefined}
            <rect
              x={INNER_PAD}
              y={t * rowH + BAR_GAP / 2}
              width={Math.max(score * chartW, 1)}
              height={barH}
              rx={3}
              class="bar"
              style:fill={themeColor(theme.id)}
            />
          {/if}
        {/each}
      {:else}
        <!-- small multiples: shared-x line rows -->
        {#each rows as row (row.theme.id)}
          <g style:--theme-color={themeColor(row.theme.id)}>
            {#if row.t > 0}
              <line
                x1={INNER_PAD}
                x2={plotW - INNER_PAD}
                y1={row.t * rowH}
                y2={row.t * rowH}
                class="sep"
              />
            {/if}

            {#if row.path}
              <path d={row.path} class="line" class:line-faded={hover !== undefined} />
            {/if}

            {#each row.pts as pt, i (pt.snippet.id)}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={DOT_R}
                class="dot"
                class:dot-faded={hover !== undefined && hover.snappedIndex !== i}
                class:dot-ghost={Number.isNaN(pt.score)}
              />
            {/each}
          </g>
        {/each}

        <!-- the vertical cursor bar -->
        {#if hover}
          <line
            x1={hover.cursorX}
            x2={hover.cursorX}
            y1={0}
            y2={totalH - 1}
            class="cursor-bar"
          />
        {/if}

        <!-- shared x-axis baseline -->
        <line
          x1={INNER_PAD}
          x2={plotW - INNER_PAD}
          y1={orderedThemes.length * rowH}
          y2={orderedThemes.length * rowH}
          class="axis"
        />
      {/if}
    </svg>
  </div>
</div>

<style>
  .outer {
    display: grid;
    /* fixed strip track so value changes can't shift the plot */
    grid-template-columns: auto 30px minmax(0, 1fr);
    column-gap: 6px;
    /* stretch so the plot column inherits the frame's height */
    align-items: stretch;
    height: 100%;
    /* tiny inset so labels don't touch the panel edge */
    padding-left: 3px;
    font-family: system-ui, sans-serif;
    color: var(--text);
  }

  .labels {
    text-align: right;
    text-wrap: nowrap;
  }

  .row-label {
    margin: 0;
    font-size: 12px;
    color: var(--theme-color, #55556b);
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .strip {
    display: flex;
    flex-direction: column;
  }

  .strip-cell {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* squircle-ish bubble; FIXED width so appearing/disappearing
     values never move the chart */
  .bubble {
    box-sizing: border-box;
    width: 42px;
    border: 1px solid color-mix(in srgb, var(--theme-color, #55556b) 45%, transparent);
    background: color-mix(in srgb, var(--theme-color, #55556b) 8%, transparent);
    color: var(--theme-color, #55556b);
    border-radius: 7px;
    padding: 1px 3px;
    font-size: 12px;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  /* reserved but invisible: keeps the space without showing a chip */
  .bubble-empty {
    border-color: transparent;
    background: transparent;
    color: transparent;
  }

  .plot {
    position: relative; /* anchor for the absolutely-positioned svg */
    min-width: 0;       /* lets the grid column shrink below content width */
  }

  /* fills the cell: the svg's size is decided purely by CSS layout,
     never by its own geometry — tracks resizes instantly */
  .plot :global(svg) {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .grid {
    stroke: #ececf4;
    stroke-width: 1;
  }

  .bar {
    opacity: 0.9;
  }

  .sep {
    stroke: #e6e6ef;
    stroke-width: 1;
  }

  .axis {
    stroke: #1b1b25;
    stroke-width: 1;
  }

  .line {
    fill: none;
    stroke: var(--theme-color, var(--accent));
    stroke-width: 1.75;
    stroke-linejoin: round;
    transition: opacity 0.12s ease;
  }

  .line-faded {
    opacity: 0.35;
  }

  .dot {
    fill: var(--theme-color, var(--accent));
    stroke: #fff;
    stroke-width: 1.5;
    transition: opacity 0.12s ease;
  }

  .dot-faded {
    opacity: 0.25;
  }

  .dot-ghost {
    fill: none;
    stroke: #ccc;
  }

  .cursor-bar {
    stroke: var(--text, #1b1b25);
    stroke-width: 1;
    opacity: 0.35;
    pointer-events: none;
  }
</style>
