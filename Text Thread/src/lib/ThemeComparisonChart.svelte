<script lang="ts">
  import { select } from 'd3-selection';
  import { scaleBand, scaleLinear } from 'd3-scale';
  import { max } from 'd3-array';
  import type { Theme, SelectableBase } from '../types'
  import { themes, mode } from '../state-data.svelte'
  import InfoPanel from './InfoPanel.svelte'

  interface Props {
    checkedGroups?: SelectableBase[];
    themes?: Theme[];
    onSelectItem?: (s: SelectableBase) => void;
    selectedItem?: SelectableBase;
    hoveredItem?: SelectableBase;
    onHoverBar?: (item: SelectableBase | undefined) => void;
    lassoItems?: SelectableBase[];
  }
  
  let { checkedGroups = [], onSelectItem, selectedItem, hoveredItem, onHoverBar, lassoItems = [] }: Props = $props();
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
    const transient = [hovered, hoveredItem].find(hasBar);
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

  const onMouseDown = (item) => {
    onSelectItem(item)
  }

  function drawChart(svgEl, ti) {
    const nBars = checkedGroups.length;
    if (nBars === 0) return;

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
            .attr('fill', 'var(--accent)')
            .on('mouseenter.focus', (_, i) => focusDoc(i))
            .on('mouseleave.focus', clear)
            .on('mousedown', (_, i) => onMouseDown(i)),
        (update) => update, // handled below
        (exit) => exit.remove()
      )
      .attr('x', (_, i) => xScale(i))
      .attr('width', xScale.bandwidth())
      .attr('y', (checked) => yScale(checked.themeScores?.[ti] ?? 0))
      .attr('height', (checked) => PLOT_HEIGHT - yScale(checked.themeScores?.[ti] ?? 0))
      .attr('tabindex', 0)
      .attr('role', 'img')
      .attr('aria-label', (checked) =>
        `${checked.name}: ${checked.themeScores?.[ti] ?? 0} out of ${maxScore} on ${themes[ti].themeName}`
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
        <div class="chart-title" title={theme.themeName}>{theme.themeName}</div>
        <svg
          class="chart-svg"
          bind:this={svgEls[ti]}
          onmouseleave={clear}
        ></svg>
      </div>
    {/each}
    <div class="item-row">
    {#each checkedGroups as item}
        <div class="chart-title" title={item.name}>{item.name}</div>
    {/each}
  </div>
  </div>

  <InfoPanel
    item={hovered ?? selectedItem}
    emptyTitle={'Hover a bar…'}
    emptyHint={'Hovering a bar highlights that document and shows the scores here. Selecting it makes the information stay.'}
    headerText={'Document Detail'}
  />

</div>

<style>
  .wrap {
    display: grid;
    grid-template-columns: 1fr 320px;
    gap: 5px;
    align-items: start;
  }

  .charts {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 6px 14px;
    min-width: 150px;
  }
  
  .item-row {
    display: flex;
    padding-left: 110px;
  }

  .item-row .chart-title {
    flex-grow: 1;
    text-wrap: nowrap;
    text-overflow: ellipsis;
    flex-basis: -webkit-fill-available;
  }
  
  .chart-row {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 14px;
    align-items: center;
    padding: 10px 0 0 0;
    border-bottom: 1px solid var(--border);
  }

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

  .chart-svg {
    width: 100%;
    height: 56px;
    display: block;
  }

  .chart-svg :global(.col) {
    cursor: pointer;
    transition: opacity 0.12s;
  }

  
  @media (max-width: 700px) {
    .wrap { grid-template-columns: 1fr; }
  }
</style>
