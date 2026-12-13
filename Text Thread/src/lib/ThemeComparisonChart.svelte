<script lang="ts">
  import { select } from 'd3-selection';
  import { scaleBand, scaleLinear } from 'd3-scale';
  import { max } from 'd3-array';
  import type { Theme, SelectableBase } from '../types'
  import { themes, mode } from '../state-data.svelte'
  import { themeColor } from './theme-colors';
  import { sortState, toggleThemeSort, sortItems } from './sort-state.svelte';

  interface Props {
    checkedGroups?: SelectableBase[];
    themes?: Theme[];
    onSelectItem?: (s: SelectableBase) => void;
    selectedItem?: SelectableBase;
    hoveredItem?: SelectableBase;
    onHoverBar?: (item: SelectableBase | undefined) => void;
    lassoItems?: SelectableBase[];
    onBrushSelect?: (items: SelectableBase[]) => void;
  }
  
  let { checkedGroups: unsortedGroups = [], onSelectItem, selectedItem, hoveredItem, onHoverBar, lassoItems = [], onBrushSelect }: Props = $props();
    // Index of the theme to sort by; null = keep the order the list gave us.
  // Same ordering the list uses, so the bars and the list always agree.
  const checkedGroups = $derived(sortItems(unsortedGroups, sortState));

  
  let maxScore = 1;

  const PLOT_HEIGHT = 50;

  let svgEls = $state([]);
  let hovered: SelectableBase = $state(undefined);
  
  $effect(() => {
    onHoverBar?.(hovered);
  });

// What the bars should emphasize, hovering is first priority then the items
// selected elsewhere (scatter plot, list). If the selected item has no bar
// (it isn't checked), emphasize nothing rather than dimming every bar.
const hasBar = (item?: SelectableBase) =>
  item !== undefined && checkedGroups.some((g) => g.id === item.id);

  // A hover (bar or scatter point) overrides everything with a single item;
  // otherwise emphasize the lasso set plus the selected item (if it has a bar).
  let focusedIds: Set<string | number> | undefined = $derived.by(() => {
    const transient = brushing ? undefined : [hovered, hoveredItem].find(hasBar);
    if (transient) return new Set([transient.id]);

    const ids = new Set<string | number>(lassoItems.filter(hasBar).map((i) => i.id));
    if (hasBar(selectedItem)) ids.add(selectedItem!.id);
    return ids.size > 0 ? ids : undefined;
  });

  function focusDoc(item: SelectableBase) {
    hovered = item;
  }

  function clear() {
    hovered = undefined;
  }

    // ---- brushing ----
  // Persistent index range into checkedGroups; null = no brush.
  let brush: { lo: number; hi: number } | null = $state(null);
  let brushing = $state(false); // true only while a drag is in progress

  // bars are evenly spaced bands, so pointer x maps directly to a bar index
  function idxAt(clientX: number, rect: DOMRect) {
    const frac = (clientX - rect.left) / rect.width;
    return Math.min(checkedGroups.length - 1, Math.max(0, Math.floor(frac * checkedGroups.length)));
  }

  function dragBrush(e: PointerEvent, kind: 'new' | 'move' | 'left' | 'right') {
    if (e.button !== 0 || checkedGroups.length === 0) return;
    e.preventDefault();
    e.stopPropagation();

    const cell = (e.currentTarget as HTMLElement).closest('.chart-cell') as HTMLElement;
    const rect = cell.getBoundingClientRect();
    const n = checkedGroups.length;
    const startX = e.clientX;
    const startIdx = idxAt(startX, rect);
    const startRange = brush ? { ...brush } : null;
    const shift = e.shiftKey;
    let dragged = false;

    const apply = (lo: number, hi: number) => {
      if (brush && brush.lo === lo && brush.hi === hi) return;
      brush = { lo, hi };
      onBrushSelect?.(checkedGroups.slice(lo, hi + 1)); // live update while dragging
    };

    const move = (ev: PointerEvent) => {
      if (!dragged && Math.abs(ev.clientX - startX) < 4) return; // still a click
      dragged = true;
      brushing = true;
      const idx = idxAt(ev.clientX, rect);

      if (kind === 'new') {
        apply(Math.min(startIdx, idx), Math.max(startIdx, idx));
      } else if (startRange) {
        const { lo, hi } = startRange;
        if (kind === 'move') {
          const d = Math.max(-lo, Math.min(n - 1 - hi, idx - startIdx)); // clamp inside the chart
          apply(lo + d, hi + d);
        } else if (kind === 'left') {
          apply(Math.min(idx, hi), hi);
        } else {
          apply(lo, Math.max(idx, lo));
        }
      }
    };

    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      brushing = false;
      if (dragged) return;
      // no drag: shift+click clears the brush/lasso set, plain click on empty space selects the bar
      if (shift) {
        brush = null;
        onBrushSelect?.([]);
      } else if (kind === 'new') {
        onSelectItem?.(checkedGroups[startIdx]);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  // Drop the band if the selection no longer matches it: the lasso replaced it,
  // or the checked documents changed so the indices point at different bars.
  $effect(() => {
    if (!brush || brushing) return;
    const expected = checkedGroups.slice(brush.lo, brush.hi + 1).map((g) => g.id);
    const actual = new Set(lassoItems.map((i) => i.id));
    if (expected.length !== actual.size || expected.some((id) => !actual.has(id))) brush = null;
  });

  /*
   * Draw all charts. Re-runs whenever props, DOM nodes, or hover state change.
   * The data join makes this idempotent — safe to call repeatedly.
   */
  $effect(() => {
    const els = svgEls;
    const ths = themes;
    const docs = checkedGroups;
    if (!els || els.length !== ths.length) return;
    ths.forEach((_, ti) => {
      if (els[ti]) drawChart(els[ti], ti, ths, docs, maxScore);
    });
  });

  function drawChart(svgEl, ti) {
    const nBars = checkedGroups.length;
    if (nBars === 0) {
      select(svgEl).selectAll('rect').remove();
      return;
    }
    const si = themes[ti].index; // score slot for this theme; not necessarily its position in `themes`
    // shared scales — bars fill the full width of each chart
    const width = 1 * nBars; // viewBox units, stretched to container
    const xScale = scaleBand()
      .domain(checkedGroups.map((_, i) => i))
      .range([0, width])
      .paddingInner(0.03);
    const yScale = scaleLinear()
      .domain([0, maxScore])
      .range([PLOT_HEIGHT, 0]); // inverted: svg y grows downward

    const svg = select(svgEl)
      .attr('viewBox', `0 0 ${width} ${PLOT_HEIGHT}`)
      .attr('preserveAspectRatio', 'none');

    svg.selectAll('rect')
      .data(checkedGroups, (checked) => checked.name)
      .join(
        (enter) =>
          enter
            .append('rect')
            .attr('class', 'col')
            // .attr('x', (_, i) => xScale(i))
            .attr('width', xScale.bandwidth())
            .attr('fill', themeColor(themes[ti].id))
            .on('mouseenter.focus', (_, i) => focusDoc(i))
            .on('mouseleave.focus', clear),
        (update) => update, // handled below
        (exit) => exit.remove()
      )
      .attr('x', (_, i) => xScale(i))
      .attr('width', xScale.bandwidth())
      .attr('y', (checked) => yScale(checked.themeScores?.[si] ?? 0))
      .attr('height', (checked) => PLOT_HEIGHT - yScale(checked.themeScores?.[si] ?? 0))
      .attr('tabindex', 0)
      .attr('role', 'img')
      .attr('aria-label', (checked) =>
        `${checked.name}: ${checked.themeScores?.[si] ?? 0} out of ${maxScore} on ${themes[ti].themeName}`
      )
      .on('focus.a11y', function (_, i) {
        this.scrollIntoView?.({ block: 'nearest' });
        focusDoc(i);
      })
      .on('blur.a11y', clear);
  }

  /** dim every bar not in the focused set, in every chart */
  $effect(() => {
    const ids = focusedIds;
    const els = svgEls;
    checkedGroups; // re-apply after bars are redrawn
    els.forEach((el) => {
      if (!el) return;
      select(el)
        .selectAll('rect')
        .style('opacity', (item: any) => (!ids || ids.has(item.id) ? 1 : 0.25));
    });
  });

  $inspect('3 chart:', hoveredItem?.id, focusedItem?.id);
</script>

<div class="wrap">
  <div class="charts">
    {#each themes as theme, ti}
      <div class="chart-row">
        <button
          class="chart-title sort-label"
          class:active={sortState.sortType === 'theme' && sortState.sortTheme?.id === theme.id}
          title="Sort by {theme.themeName} (click again to reset)"
          onclick={() => toggleThemeSort(theme)}
        >{theme.themeName}</button>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="chart-cell" onpointerdown={(e) => dragBrush(e, 'new')}>
          <svg
            class="chart-svg"
            bind:this={svgEls[ti]}
            onmouseleave={clear}
          ></svg>
          {#if brush}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              class="brush-band"
              style:left="{(brush.lo / checkedGroups.length) * 100}%"
              style:width="{((brush.hi - brush.lo + 1) / checkedGroups.length) * 100}%"
              onpointerdown={(e) => dragBrush(e, 'move')}
            >
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="brush-handle left" onpointerdown={(e) => dragBrush(e, 'left')}></div>
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="brush-handle right" onpointerdown={(e) => dragBrush(e, 'right')}></div>
            </div>
          {/if}
        </div>
      </div>
    {/each}
<!--     <div class="item-row">
      {#each checkedGroups as item}
        <div class="item-label">
          <span title={item.name}>{item.name}</span>
        </div>
      {/each}
    </div> -->
  </div>
</div>

<style>
  .wrap {
    flex: 1 1 0;          /* fill the pane body, which is a flex column */
    min-height: 0;        /* allow shrinking; without this it overflows the pane */
    display: flex;
    flex-direction: column;
  }

  .charts {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 6px 14px;
    min-width: 150px;
  }

  .chart-row {
    flex: 1 1 0;          /* every theme row gets an equal share of the height */
    min-height: 0;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: 110px 1fr;
    grid-template-rows: minmax(0, 1fr);
    gap: 14px;
    align-items: center;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }

  .chart-svg {
    width: 100%;
    height: 100%;         /* fills the row instead of a fixed 56px */
    display: block;
  }
  
  .item-row {
    display: flex;
    padding-left: 110px;
  }

 /*  .item-label {
    flex: 1 1 0;       
    min-width: 0;
    display: flex;
    justify-content: center; 
  }

  .item-label span {
    writing-mode: vertical-rl;  
    max-height: 120px;          
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
  } */
  

  .chart-row:last-child {
    border-bottom: none;
  }

  .chart-title {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sort-label {
    background: none;
    border: none;
    padding: 0;
    text-align: left;
    font-family: inherit;
    color: inherit;
    cursor: pointer;
  }

  .sort-label:hover {
    text-decoration: underline;
  }

  .sort-label.active::after {
    content: ' ▼';
    font-size: 10px;
    color: var(--accent);
  }

  .chart-svg :global(.col) {
    cursor: pointer;
    transition: opacity 0.12s;
  }

  .chart-cell {
    position: relative;
    min-width: 0;
    height: 100%;
    min-height: 0;
    touch-action: none;
    user-select: none;
  }

  .brush-band {
    position: absolute;
    top: 0;
    bottom: 0;
    background: rgba(16, 15, 19, 0.15);
    border-left: 1px solid #535353;
    border-right: 1px solid #535353;
    cursor: grab;
  }

  .brush-band:active {
    cursor: grabbing;
  }

  .brush-handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 8px;
    cursor: ew-resize;
  }

  .brush-handle.left {
    left: -4px;
  }

  .brush-handle.right {
    right: -4px;
  }

  @media (max-width: 700px) {
    .wrap { grid-template-columns: 1fr; }
  }
</style>
