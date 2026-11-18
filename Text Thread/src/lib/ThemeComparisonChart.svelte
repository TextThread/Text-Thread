<!--
  CreatorThemeLines.svelte — Svelte 5 (runes) + D3

  Props:
    checkedCreators  — Creator[] currently checked in the list view
                       (pass [] to show an empty chart)
    themes           — all Themes (x-axis ordered by theme.index)

  Behaviour:
    - Single line chart: x-axis is the set of themes (categorical,
      one slot each), y-axis is the creator's theme score, 0–1
      with ticks at 0, 0.25, 0.5, 0.75, 1.
    - One overlaid line per checked creator, all in the same
      translucent colour so overlapping/crossing segments read
      darker and denser.
    - Hovering a line (or its dots) makes that creator's line
      fully opaque and shows a tooltip with the exact score for
      the nearest theme slot.
    - Empty selection still renders axes and gridlines, just no
      lines. No chart border.
-->

<script lang="ts">
    import { scalePoint, scaleLinear } from "d3-scale";
    import { line } from "d3-shape";
    import type { Theme, Creator } from '../types'
  
    interface Props {
      checkedCreators?: Creator[];
      themes?: Theme[];
    }
  
    let { checkedCreators = [], themes = [] }: Props = $props();
  
    // ---- geometry ----------------------------------------------------------
    const TOP_PAD = 24;
    const BOTTOM_PAD = 56; // room for rotated theme labels
    const LEFT_PAD = 48;
    const RIGHT_PAD = 16;
    const TICKS = [0, 0.25, 0.5, 0.75, 1];
    const DOT_R = 4;
  
    // ---- state -------------------------------------------------------------
    let containerEl: HTMLElement | undefined = $state();
    let width = $state(600);
    const height = 340;
    let hover = $state<{ creator: Creator; themeIdx: number; x: number; y: number } | null>(
      null,
    );
  
    // ---- derived -----------------------------------------------------------
    const orderedThemes = $derived([...themes].sort((a, b) => a.index - b.index));
  
    const chartW = $derived(Math.max(width - LEFT_PAD - RIGHT_PAD, 1));
    const chartH = height - TOP_PAD - BOTTOM_PAD;
  
    // categorical x: one slot per theme, evenly spaced
    const xScale = $derived(
      scalePoint<string>()
        .domain(orderedThemes.map((t) => t.themeName))
        .range([LEFT_PAD, LEFT_PAD + chartW])
        .padding(0.5),
    );
  
    const yScale = $derived(
      scaleLinear<number, number>() // eslint-disable-line -- see import note
        .domain([0, 1])
        .range([TOP_PAD + chartH, TOP_PAD]),
    );
  
    // duplicate of the above scale, kept separate for clarity
    const yAxis = $derived(
      scaleLinear<number, number>()
        .domain([0, 1])
        .range([TOP_PAD + chartH, TOP_PAD]),
    );
  
    interface Row {
      creator: Creator;
      pts: { themeIdx: number; x: number; y: number; score: number }[];
      path: string;
    }
  
    const rows: Row[] = $derived(
      checkedCreators.map((creator) => {
        const pts = orderedThemes
          .map((_, i) => {
            const raw = creator.themeScores?.[i];
            const score = typeof raw === "number" ? raw : NaN;
            return {
              themeIdx: i,
              x: xScale(orderedThemes[i].themeName) ?? 0,
              y: Number.isNaN(score)
                ? NaN
                : yAxis(Math.min(Math.max(score, 0), 1)),
              score,
            };
          })
          .filter((p) => !Number.isNaN(p.score));
  
        const path =
          pts.length > 1
            ? (line<{ x: number; y: number }>()
                .x((d) => d.x)
                .y((d) => d.y)(pts) ?? "")
            : "";
        return { creator, pts, path };
      }),
    );
  
    // keep the svg width in sync with the container
    $effect(() => {
      if (!containerEl) return;
      const ro = new ResizeObserver(([entry]) => {
        width = entry.contentRect.width;
      });
      ro.observe(containerEl);
      return () => ro.disconnect();
    });
  
    // approximate hit-testing: nearest line point wins the hover
    function onMove(e: MouseEvent): void {
      if (rows.length === 0) {
        hover = null;
        return;
      }
      const rect = containerEl!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let best: { row: Row; pt: Row["pts"][number]; dist: number } | null = null;
      for (const row of rows) {
        for (const pt of row.pts) {
          const d = (pt.x - mx) ** 2 + (pt.y - my) ** 2;
          if (!best || d < best.dist) best = { row, pt, dist: d };
        }
      }
      // ignore clicks far from any point (radius²  = 18²)
      hover =
        best && best.dist < 324
          ? { creator: best.row.creator, themeIdx: best.pt.themeIdx, x: best.pt.x, y: best.pt.y }
          : null;
    }
  </script>
  
  <div class="wrapper" bind:this={containerEl} onmousemove={onMove} onmouseleave={() => (hover = null)}>
    <svg width={width} height={height} role="img" aria-label="Creator theme score comparison">
      <!-- gridlines + y ticks -->
      {#each TICKS as tick (tick)}
        <line
          x1={LEFT_PAD}
          x2={LEFT_PAD + chartW}
          y1={yAxis(tick)}
          y2={yAxis(tick)}
          class="grid"
        />
        <text x={LEFT_PAD - 10} y={yAxis(tick) + 4} text-anchor="end" class="tick-label">
          {tick}
        </text>
      {/each}
  
      <!-- x slots: faint dividers + theme labels -->
      {#each orderedThemes as theme, i (theme.id)}
        {@const x = xScale(theme.themeName) ?? 0}
        {#if i > 0}
          <line x1={x} x2={x} y1={TOP_PAD} y2={TOP_PAD + chartH} class="slot-divider" />
        {/if}
        <text
          x={x}
          y={TOP_PAD + chartH + 18}
          text-anchor="start"
          class="tick-label"
          class:tick-label-active={hover?.themeIdx === i}
        >
          {theme.themeName}
        </text>
      {/each}
  
      <!-- translucent creator lines; hovered one goes opaque -->
      {#each rows as row (row.creator.id)}
        {@const isHover = hover?.creator.id === row.creator.id}
        {#if row.path}
          <path d={row.path} class="line" class:line-hover={isHover} />
        {/if}
        {#each row.pts as pt (pt.themeIdx)}
          <circle
            cx={pt.x}
            cy={pt.y}
            r={isHover ? DOT_R + 2 : DOT_R}
            class="dot"
            class:dot-hover={isHover}
          />
        {/each}
      {/each}
  
      <!-- empty state hint -->
      {#if rows.length === 0}
        <text x={LEFT_PAD + chartW / 2} y={TOP_PAD + chartH / 2} text-anchor="middle" class="empty">
          Select creators to compare
        </text>
      {/if}
    </svg>
  
    {#if hover}
      <div
        class="tooltip"
        style:left={Math.min(hover.x + 12, width - 200)}px;
        style:top={Math.max(hover.y - 64, 0)}px
      >
        <span class="tt-name">{hover.creator.name}</span>
        <span class="tt-score">{hover.creator.themeScores[hover.themeIdx].toFixed(2)}</span>
        <div class="tt-theme">{orderedThemes[hover.themeIdx]?.themeName}</div>
      </div>
    {/if}
  </div>
  
  <style>
    .wrapper {
      position: relative;
      font-family: system-ui, sans-serif;
      color: #1b1b25;
    }
  
    .grid {
      stroke: #ececf4;
      stroke-width: 1;
    }
  
    .slot-divider {
      stroke: #f2f2f8;
      stroke-width: 1;
    }
  
    .tick-label {
      font-size: 12px;
      fill: #55556b;
    }
  
    .tick-label-active {
      fill: #1b1b25;
      font-weight: 600;
    }
  
    /* all lines share one translucent colour; overlap = darker */
    .line {
      fill: none;
      stroke: rgba(109, 74, 255, 0.28);
      stroke-width: 2.25;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
  
    .line-hover {
      stroke: #6d4aff;
      stroke-width: 2.75;
    }
  
    .dot {
      fill: rgba(109, 74, 255, 0.28);
      stroke: none;
    }
  
    .dot-hover {
      fill: #6d4aff;
    }
  
    .empty {
      font-size: 13px;
      fill: #9898aa;
    }
  
    .tooltip {
      position: absolute;
      width: 190px;
      padding: 8px 10px;
      background: #1b1b25;
      color: #fff;
      border-radius: 8px;
      font-size: 12px;
      pointer-events: none;
      z-index: 1;
    }
  
    .tt-name {
      font-weight: 600;
      margin-right: 6px;
    }
  
    .tt-score {
      color: #b9a8ff;
      font-weight: 600;
    }
  
    .tt-theme {
      margin-top: 4px;
      opacity: 0.85;
    }
  </style>
  