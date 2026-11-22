<script lang="ts">
  import './lloom-data-parser'
  import type { Size, ListItem } from './types'
  import Spacer from './lib/Spacer.svelte'
  import SplitView from './lib/SplitView.svelte'
  import PDFViewer from './lib/PDFViewer.svelte'
  import ThemeSmallMultiples from './lib/ThemeSmallMultiples.svelte'
  import ThemeComparisonChart from './lib/ThemeComparisonChart.svelte'
  import List from './lib/List.svelte'
  import { creators, documents, mode } from './state-data.svelte'
  import ShadedContourScatterPlot from './lib/ShadedContourScatterPlot.svelte'
  import ModeButton from './lib/ModeButton.svelte';

  const PANELS = {
    LIST: 'list',
    PARALLEL_COORDINATED: 'parallel coordinates',
    READER: 'reader',
    SCATTER_PLOT: 'scatter plot',
    SMALL_MULTIPLE: 'small multiple',
  }

  const margin = 40;
  let panelSizes = $state<Record<string, Size>>(Object.values(PANELS).map((x: string) => {
    const o: Record<string, Size> = {};
    o[x] = { width: 0, height: 0 };
    return o
  }).reduce((x, y) => ({...x, ...y})));
  let selectedCreators = $state<Record<string | number, boolean>>({});
  let selectedDocuments = $state<Record<string | number, boolean>>({});
  let [listItems, listGroups] = $derived.by(() => {
    const documentList = documents.map<ListItem>((d) => ({
      ...d,
      get checked() { return selectedDocuments[d.id] },
      set checked(value: boolean) { selectedDocuments[d.id] = value },
    }));

    const creatorList = creators.map<ListItem>((c) => ({
      ...c,
      get checked() { return selectedCreators[c.id] },
      set checked(value: boolean) { selectedCreators[c.id] = value },
    }));
    
    return mode.selectableMode == 'creator' ? [documentList, creatorList] : [creatorList, documentList]
  });

  $inspect(panelSizes);

  const onSelectListItem = (item: ListItem) => {
    item.checked = !item.checked;
  }
</script>

<ModeButton/>
<Spacer height={`${margin}px`}/>
<section
  style:height={`calc(100vh - ${2 * margin + 2}px)`}
  style:width={`calc(100vw - ${2 * margin + 2}px)`}
  style:align-self='center'
>
  <SplitView orientation="horizontal" size1={panelSizes[PANELS.READER]}>
    {#snippet first()}
      <PDFViewer url="./documents/InfoVis Project Proposal.pdf" />
    {/snippet}
    {#snippet second()}
      <SplitView orientation="vertical">
        {#snippet first()}
          <SplitView orientation="horizontal" bind:size1={panelSizes[PANELS.SCATTER_PLOT]} bind:size2={panelSizes[PANELS.SMALL_MULTIPLE]}>
            {#snippet first()}
            <ShadedContourScatterPlot 
              bind:size={panelSizes[PANELS.SCATTER_PLOT]}
              onSelectItem={onSelectListItem}
              selectableItems={listGroups}
            />
            {/snippet}
            {#snippet second()}
              <ThemeSmallMultiples
                bind:size={panelSizes[PANELS.SMALL_MULTIPLE]}
                selectedItems={listGroups.filter((l) => l.checked)}
              />
            {/snippet}
          </SplitView>
        {/snippet}
        {#snippet second()}
          <SplitView orientation="horizontal" size1={panelSizes[PANELS.LIST]} size2={panelSizes[PANELS.PARALLEL_COORDINATED]}>
            {#snippet first()}
              <List
                bind:items={listItems}
                --theme-color='#6d4aff'
              />
            {/snippet}
            {#snippet second()}
              <ThemeComparisonChart
                checkedGroups={listItems.filter((l) => l.checked)}
              />
            {/snippet}
          </SplitView>
        {/snippet}
      </SplitView>
    {/snippet}
  </SplitView>
</section>

<Spacer height={`${margin}px`}/>
