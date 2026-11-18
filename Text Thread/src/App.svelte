<script lang="ts">
  import './lloom-data-parser'
  import type { Document } from './types'
  import Spacer from './lib/Spacer.svelte'
  import LinePlot from './lib/LinePlot.svelte'
  import SplitView from './lib/SplitView.svelte'
  import Panel from './lib/Panel.svelte'
  import PDFViewer from './lib/PDFViewer.svelte'
  import ThemeSmallMultiples from './lib/ThemeSmallMultiples.svelte'
  import ThemeComparisonChart from './lib/ThemeComparisonChart.svelte'
  import List, { type ListItem } from './lib/List.svelte'
  import { creators, documents, themes, snippets } from './state-data.svelte'
  import ShadedContourScatterPlot from './lib/ShadedContourScatterPlot.svelte'

  const PANELS = {
    CONTOUR: 'contour',
    LIST: 'list'
  }

  const margin = 50;
  const d = Array.from({length: 100}, (_, n) => Math.sin(n/(2*Math.PI)));
  let panelSizes = $state<Record<string, { width: number, height: number}>>(Object.values(PANELS).map((x: string) => {
    const o:any = {};
    o[x] = { width: 0, height: 0 };
    return o
  }).reduce((x, y) => ({...x, ...y})));
  let checkedState = $state<Record<string | number, boolean>>({});
  let list_items = $derived(creators.map<ListItem>((creator, i) => ({
    id: creator.id,
    label: creator.name,
    get checked() { return checkedState[creator.id] },
    set checked(value: boolean) { checkedState[creator.id] = value },
    values: documents
      .filter(document => creator.documentIds.includes(document.id))
      .map(document => document.themeScores)
      .reduce((currentDocumentThemeScores, sumDocumentThemeScores, index, allFilteredDocumentThemeScore) => {
        let newSumDocumentThemeScores = sumDocumentThemeScores.map((dts, i) => dts + currentDocumentThemeScores[i]);

        if (index == allFilteredDocumentThemeScore.length - 1)
        {
          newSumDocumentThemeScores = newSumDocumentThemeScores.map(dts => dts / allFilteredDocumentThemeScore.length);
        }

        return newSumDocumentThemeScores;
      })
  })));

   const onSelectScatterItem = (d: Document) => {
    //  console.log(d);
     checkedState[d.creatorId] = !checkedState[d.creatorId];
    //  console.log($state.snapshot(checkedState));
   }
</script>

<Spacer height={`${margin}px`}/>
<div class="ticks"></div>

<section
  style:height={`calc(100vh - ${2 * margin + 2}px)`}
  style:width={`calc(100vw - ${2 * margin + 2}px)`}
  style:align-self='center'
>
  <SplitView orientation="horizontal">
    {#snippet first()}
      <PDFViewer url="./documents/InfoVis Project Proposal.pdf" />
    {/snippet}
    {#snippet second()}
      <SplitView orientation="vertical" bind:width1={panelSizes[PANELS.CONTOUR].width} bind:height1={panelSizes[PANELS.CONTOUR].height}>
        {#snippet first()}
          <SplitView orientation="horizontal">
            {#snippet first()}
            <ShadedContourScatterPlot 
              bind:width={panelSizes[PANELS.CONTOUR].width}
              bind:height={panelSizes[PANELS.CONTOUR].height}
              documents={documents}
              themes={themes}
              onSelectDoc={onSelectScatterItem}
            />
            {/snippet}
            {#snippet second()}
              <ThemeSmallMultiples selectedDocument={{ id: 0, title: '' }} {snippets} {themes} />
            {/snippet}
          </SplitView>
        {/snippet}
        {#snippet second()}
          <SplitView orientation="horizontal">
            {#snippet first()}<List bind:items={list_items} {themes} --theme-color='#6d4aff' />{/snippet}
            {#snippet second()}<ThemeComparisonChart checkedCreators={creators} {themes}/>{/snippet}
          </SplitView>
        {/snippet}
      </SplitView>
    {/snippet}
  </SplitView>
</section>

<div class="ticks"></div>
<Spacer height={`${margin}px`}/>
