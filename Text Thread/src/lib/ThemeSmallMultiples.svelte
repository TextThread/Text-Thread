<!--
  ThemeSmallMultiples.svelte — Svelte 5 (runes) + D3

  Props:
    selectedDocument  — the currently selected Document (or null)
    snippets          — all Snippets (filtered internally by documentId)
    themes            — all Themes (panels ordered by theme.index)

  Behaviour:
    - Vertically stacked small multiples, one line chart per theme,
      sharing a single x-axis spanning the document's snippets
      ordered by documentPosition (first → last).
    - No y-axis numbers; each row is labelled with its theme name.
    - A theme with no score data still gets its (empty) row.
    - Hovering a dot shows a tooltip with the theme, the score,
      and the snippet text.
    - Renders nothing when no document is selected or the
      document has no snippets at all.
-->

<script lang="ts">
    import { scaleLinear } from "d3-scale";
    import { line } from "d3-shape";
    import type { Theme, Snippet, Size, SelectableBase, Scored } from '../types'
    import { documents, themes, snippets } from "../state-data.svelte";
  
    interface PointMark {
      x: number;
      y: number;
      score: number; // NaN when the theme has no score for this snippet
      snippet: Snippet;
    }
  
    interface Row {
      theme: Theme;
      t: number;
      pts: PointMark[]; // one per snippet; missing scores are ghosts
      path: string; // "" when fewer than 2 scored points
      scoredCount: number;
    }
  
    interface Props {
      selectedItems: SelectableBase[];
      size: Size;
    }
  
    let {
      selectedItems = [],
      size = $bindable({ height: 500, width: 600 })
    }: Props = $props();
  
    let selectedItem = $derived(selectedItems.length > 0 ? selectedItems[0] : undefined);

    // ---- geometry ----------------------------------------------------------
    const LABEL_W = 90; // space for labels
    const RIGHT_PAD = 10;
    const ROW_H = 72; // height of one small multiple
    const PAD_Y = 10; // vertical padding inside a row
    const DOT_R = 4;
  
    // ---- state -------------------------------------------------------------
    let containerEl: HTMLElement | undefined = $state();
    let hover = $state<{
      theme: Theme;
      snippet: Snippet;
      score: number;
      cx: number;
      cy: number;
    } | null>(null);
  
    // ---- derived data ------------------------------------------------------
    let orderedThemes = $derived([...themes].sort((a, b) => a.index - b.index));
    let orderedScoredPoint = $derived.by<Scored[]>(() => {
        if (selectedItem === undefined) return [];

        if ('documentIds' in selectedItem) {
            // This is a Creator
            return documents
                .filter((d) => selectedItem.documentIds.includes(d.id))
                .toSorted((a, b) => a.date.valueOf() - b.date.valueOf())
        }

        return snippets
              .filter((s) => s.documentId === selectedItem.id)
              .toSorted((a, b) => a.documentPosition - b.documentPosition)
    });
    const chartW = $derived(Math.max(size.width - LABEL_W - RIGHT_PAD, 10));
    const totalH = $derived(orderedThemes.length * ROW_H + 1);
    $effect(() => {
        size.height = totalH;
    });

    // shared x-axis: one slot per snippet, first → last
    const xScale = $derived(
      scaleLinear<number, number>()
        .domain([0, Math.max(orderedScoredPoint.length - 1, 0)])
        .range([LABEL_W, LABEL_W + chartW]),
    );
  
    const rows: Row[] = $derived(
      orderedThemes.map((theme, t) => {
        // per-row y-axis: theme score, fixed 0–1 for comparability
        const yScale = scaleLinear<number, number>()
          .domain([0, 1])
          .range([t * ROW_H + ROW_H - PAD_Y, t * ROW_H + PAD_Y]);
  
        // every snippet gets a Pt; missing scores become NaN (ghost dots)
        const pts: PointMark[] = orderedScoredPoint.map((s, i) => {
          const raw = s.themeScores?.[t];
          const score = typeof raw === "number" ? raw : NaN;
          return {
            x: xScale(i),
            y: Number.isNaN(score) ? NaN : yScale(Math.min(Math.max(score, 0), 1)),
            score,
            snippet: s,
          } as PointMark;
        });
  
        const scored = pts.filter((p) => !Number.isNaN(p.score));
  
        const path =
          scored.length > 1
            ? (line<PointMark>() //
                .x((d: PointMark) => d.x)
                .y((d: PointMark) => d.y)
                .defined((d: PointMark) => !Number.isNaN(d.score))(scored) ?? "")
            : "";
  
        return { theme, t, pts, path, scoredCount: scored.length };
      }),
    );
  
    // keep the svg width in sync with the container
    $effect(() => {
      if (!containerEl) return;
      const ro = new ResizeObserver(([entry]) => {
        size.width = entry.contentRect.width;
      });
      ro.observe(containerEl);
      return () => ro.disconnect();
    });
  
    function setHover(row: Row, pt: PointMark): void {
      if (Number.isNaN(pt.score)) return;
      hover = {
        theme: row.theme,
        snippet: pt.snippet,
        score: pt.score,
        cx: pt.x,
        cy: pt.y,
      };
    }
  </script>
  
<div class="wrapper" bind:this={containerEl}>
    {#if selectedItem?.name}
    <h3 class="doc-title">{selectedItem.name}</h3>
    {/if}

    <svg width={size.width} height={size.height} role="img" aria-label="Theme scores per snippet">
    {#each rows as row (row.theme.id)}
    <g class="multiple-graph">
        <!-- row separator (shared grid line between multiples) -->
        {#if row.t > 0}
            <line
            x1={LABEL_W}
            x2={size.width - RIGHT_PAD}
            y1={row.t * ROW_H}
            y2={row.t * ROW_H}
            class="sep"
            />
        {/if}

        <!-- theme name instead of a numbered y-axis -->
        <text
            x={LABEL_W - 10}
            y={row.t * ROW_H + ROW_H / 2}
            text-anchor="end"
            dominant-baseline="middle"
            class="row-label"
            class:row-label-empty={row.scoredCount === 0}
        >
            {row.theme.themeName}
        </text>

        <!-- the line (D3-generated path); skipped when <2 scored points -->
        {#if row.path}
            <path d={row.path} class="line" />
        {/if}

        <!-- dots: solid for real scores, hollow ghost for missing ones -->
        {#each row.pts as pt (pt.snippet.snippetId)}
            <circle
            cx={pt.x}
            cy={pt.y}
            r={hover &&
                hover.theme.id === row.theme.id &&
                hover.snippet.snippetId === pt.snippet.snippetId
                ? DOT_R + 3
                : DOT_R}
            class="dot"
            class:dot-ghost={Number.isNaN(pt.score)}
            class:dot-active={hover &&
                hover.theme.id === row.theme.id &&
                hover.snippet.snippetId === pt.snippet.snippetId}
            onmouseenter={() => setHover(row, pt)}
            onmouseleave={() => (hover = null)}
            role="graphics-symbol"
            onfocus={() => setHover(row, pt)}
            onblur={() => (hover = null)}
            />
        {/each}
        </g>
    {/each}

    <!-- the single shared x-axis baseline; no tick labels -->
    <line
        x1={LABEL_W}
        x2={size.width - RIGHT_PAD}
        y1={orderedThemes.length * ROW_H}
        y2={orderedThemes.length * ROW_H}
        class="axis"
    />
    </svg>

    {#if hover}
    <div
        class="tooltip"
        style:left={Math.min(hover.cx + 12, size.width - 210)}px;
        style:top={Math.max(hover.cy - 58, 0)}px
    >
        <span class="tt-theme">{hover.theme.themeName}</span>
        <span class="tt-score">{hover.score.toFixed(2)}</span>
        <div class="tt-text">&ldquo;{hover.snippet.text}&rdquo;</div>
    </div>
    {/if}
</div>
  
  <style>
    .wrapper {
      position: relative;
      font-family: system-ui, sans-serif;
      color: #1b1b25;
    }
  
    .doc-title {
      margin: 0 0 6px 0;
      font-size: 0.95rem;
      font-weight: 600;
    }
  
    .row-label {
      font-size: 12px;
      fill: #55556b;
    }
  
    .row-label-empty {
      fill: #aaaab8;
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
      stroke: #6d4aff;
      stroke-width: 1.75;
      stroke-linejoin: round;
    }
  
    .dot {
      fill: #6d4aff;
      stroke: #fff;
      stroke-width: 1.5;
      cursor: pointer;
      transition: r 0.1s ease;
    }
  
    .dot-ghost {
      fill: none;
      stroke: #ccc;
      cursor: default;
    }
  
    .dot-active {
      stroke: #4c2ecc;
    }
  
    .tooltip {
      position: absolute;
      width: 200px;
      padding: 8px 10px;
      background: #1b1b25;
      color: #fff;
      border-radius: 8px;
      font-size: 12px;
      pointer-events: none;
      z-index: 1;
    }
  
    .tt-theme {
      font-weight: 600;
      margin-right: 6px;
    }
  
    .tt-score {
      color: #b9a8ff;
      font-weight: 600;
    }
  
    .tt-text {
      margin-top: 4px;
      opacity: 0.85;
      overflow: hidden;
      display: -webkit-box;
      line-clamp: 3;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
    }

    .multiple-graph {
        height: calc(100% / 5);
    }
  </style>
  