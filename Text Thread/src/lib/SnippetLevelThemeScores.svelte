<script lang="ts">
    import { scaleLinear } from "d3-scale";
    import { line } from "d3-shape";
    import type { Theme, Snippet, Size, SelectableBase, Scored } from '../types'
    import { documents, themes, snippets, mode } from "../state-data.svelte";
    import InfoPanel from './InfoPanel.svelte'
    import { themeColor } from './theme-colors';

    interface PointMark {
      x: number;
      y: number;
      score: number; // NaN when the theme has no score for this snippet
      snippet: Snippet & Document;
    }
  
    interface Row {
      theme: Theme;
      t: number;
      pts: PointMark[]; // one per snippet; missing scores are ghosts
      path: string; // "" when fewer than 2 scored points
      scoredCount: number;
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
    const LABEL_W = 10; // space for labels
    const RIGHT_PAD = 10;
    const ROW_H = 35; // height of one small multiple
    const PAD_Y = 10; // vertical padding inside a row
    const DOT_R = 4;
    
    // ---- state -------------------------------------------------------------
    let containerEl: HTMLElement | undefined = $state();
    let hover = $state<{
      theme: Theme;
      snippet: Snippet & Document;
      score: number;
      cx: number;
      cy: number;
    } | undefined>(undefined);
    
    // ---- derived data ------------------------------------------------------
    let orderedThemes = $derived([...themes].sort((a, b) => a.index - b.index));
    let orderedScoredPoint = $derived.by<Scored[]>(() => {
        if (selectedItem === undefined) return [];

        if ('documentIds' in selectedItem) {
            // This is a Creator
            return documents
                .filter((d) => selectedItem.documentIds.includes(d.id))
                .toSorted((a, b) => a.id - b.id)
        }

        return snippets
              .filter((s) => s.documentId === selectedItem.documentId)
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
    $inspect(rows);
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

  <div class="inner-chart">
    <div class="chart">

      <div class="labels">
        {#each rows as row (row.theme.id)}
          <p
              x={LABEL_W - 10}
              y={row.t * ROW_H + ROW_H / 2}
              height={ROW_H}
              text-anchor="end"
              dominant-baseline="middle"
              class="row-label"
              class:row-label-empty={row.scoredCount === 0}
          >
              {row.theme.themeName}
          </p>
        {/each}
      </div>
  
      <svg width={size.width} height={size.height} role="img" aria-label="Theme scores per snippet">
      {#each rows as row (row.theme.id)}
      <g class="multiple-graph" style:--theme-color={themeColor(row.theme.id)}>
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
  
          <!-- the line (D3-generated path); skipped when <2 scored points -->
          {#if row.path}
              <path d={row.path} class="line" />
          {/if}
  
          <!-- dots: solid for real scores, hollow ghost for missing ones -->
          {#each row.pts as pt (pt.snippet.id)}
              <circle
              cx={pt.x}
              cy={pt.y}
              r={hover &&
                  hover.theme.id === row.theme.id &&
                  hover.snippet.id === pt.snippet.id
                  ? DOT_R + 3
                  : DOT_R}
              class="dot"
              class:dot-ghost={Number.isNaN(pt.score)}
              class:dot-active={hover &&
                  hover.theme.id === row.theme.id &&
                  hover.snippet.id === pt.snippet.id}
              onmouseenter={() => setHover(row, pt)}
              onmouseleave={() => (hover = undefined)}
              role="graphics-symbol"
              onfocus={() => setHover(row, pt)}
              onblur={() => (hover = undefined)}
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
    </div>

    <InfoPanel
      item={hover?.snippet}
      emptyTitle={'Hover a point…'}
      emptyHint={'Hovering a point on the line chart and see the theme scores.'}
      headerText={`${mode.selectableMode == 'creator' ? 'Document' : 'Snippet'} Rating`}
    />
  </div>
</div>
  
  <style>
    .wrapper {
      position: relative;
      font-family: system-ui, sans-serif;
      color: var(--text);
    }

    .inner-chart {
      /* display: grid; */
      grid-template-columns: 1fr 220px;
    }

    .chart {
      display: flex;
    }
  
    .doc-title {
      margin: 0 0 6px 0;
      font-size: 0.95rem;
      font-weight: 600;
    }
  
    .labels {
      text-align: right;
      text-wrap: nowrap;
    }

    .row-label {
      font-size: 12px;
      fill: #55556b;
      height: 35px;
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
      stroke: var(--theme-color, var(--accent));
      stroke-width: 1.75;
      stroke-linejoin: round;
    }
  
    .dot {
      fill: var(--theme-color, var(--accent));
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
      stroke: var(--accent-hover);
    }
  
    .multiple-graph {
        height: calc(100% / 5);
    }
  </style>
  