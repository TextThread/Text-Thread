<script lang="ts">
  import './lloom-data-parser'
  import type { Document, Size, ListItem, SelectableBase } from './types'
  import Spacer from './lib/Spacer.svelte'
  import SplitView from './lib/SplitView.svelte'
  import PDFViewer from './lib/PDFViewer.svelte'
  import SnippetLevelThemeScores from './lib/SnippetLevelThemeScores.svelte'
  import ThemeComparisonChart from './lib/ThemeComparisonChart.svelte'
  import List from './lib/List.svelte'
  import { creators, documents, mode } from './state-data.svelte'
  import ShadedContourScatterPlot from './lib/ShadedContourScatterPlot.svelte'
  import InfoPanel from './lib/InfoPanel.svelte'
  import ModeButton from './lib/ModeButton.svelte';

  const PANELS = {
    LIST: 'list',
    PARALLEL_COORDINATED: 'parallel coordinates',
    READER: 'reader',
    SCATTER_PLOT: 'scatter plot',
    SMALL_MULTIPLE: 'small multiple',
  }

  const margin = 40;
  let pdfLink = $state('');
  let panelSizes = $state<Record<string, Size>>(Object.values(PANELS).map((x: string) => {
    const o: Record<string, Size> = {};
    o[x] = { width: 0, height: 0 };
    return o
  }).reduce((x, y) => ({...x, ...y})));
  let selectedCreators = $state<Record<string | number, boolean>>({});
  let selectedCreatorId = $state<string | number | undefined>(undefined);
  let selectedDocuments = $state<Record<string | number, boolean>>({});
  let selectedDocumentId = $state<string | number | undefined>(undefined);
  let snippetCount = $state(0);
  
    let filteredItems = $state<ListItem[]>([]);

  // Checked documents among those the list currently shows; if none are checked,
  // everything the list shows.
  const shownGroups = $derived.by(() => {
    const checked = filteredItems.filter((l) => l.checked);
    return checked.length === 0 ? filteredItems : checked;
  });
  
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
    
    return mode.selectableMode == 'creator' ? [creatorList, documentList] : [documentList, creatorList];
  });
  let selectedItem = $derived.by(() => {
    return listItems.find((l) => mode.selectableMode == 'creator' ? l.id == selectedCreatorId : l.id == selectedDocumentId);
  });
  let hoveredItem = $state<SelectableBase | undefined>(undefined);
  let hoveredBarItem = $state<SelectableBase | undefined>(undefined);
  // bar hover > scatter hover > selection, same priority the chart used
  let detailItem = $derived(hoveredBarItem ?? hoveredItem ?? selectedItem);    
    // undefined = nothing checked = show every point
  let visibleIds = $derived(new Set(shownGroups.map((l) => l.id)));
  let lassoItems = $state<SelectableBase[]>([]);

  // ids differ between creators and documents, so drop the lasso when the mode flips
  $effect(() => {
    mode.selectableMode;
    lassoItems = [];
  });

  $inspect(pdfLink);

  const onSelectListItem = (item: ListItem) => {
    item.checked = !item.checked;
  }

  const onSelectItem = (item: SelectableBase) => {
    if (mode.selectableMode == 'creator') {
      if (selectedCreatorId == item?.id) {
        selectedCreatorId = undefined;
        return;
      }

      selectedCreatorId = item?.id;
      return;
    }

    if (selectedDocumentId == item?.id) {
      selectedDocumentId = undefined;
      pdfLink = '';
      return;
    }
    
    pdfLink = `documents/${(item as Document).documentId}.pdf`;
    selectedDocumentId = item?.id;
  }

    // Non-toggling select, for when something other than a click picks an item
  // (e.g. the list's sort reference).
  const selectItem = (item: SelectableBase) => {
    if (mode.selectableMode == 'creator') {
      selectedCreatorId = item.id;
      return;
    }
    pdfLink = `documents/${(item as Document).documentId}.pdf`;
    selectedDocumentId = item.id;
  };

</script>

<Spacer height={`${margin}px`}/>
<section
  style:height={`calc(100vh - ${2 * margin + 2}px)`}
  style:width={`calc(100vw - ${2 * margin + 2}px)`}
  style:align-self='center'
>
  <!-- outer split: list on the left -->
<SplitView orientation="horizontal" title1={mode.selectableMode == 'creator' ? 'Creator Selector' : 'Document Selector'} bind:size1={panelSizes[PANELS.LIST]} percentSplit={25} showSecond={true}>
    {#snippet first()}
      <List
        bind:items={listItems}
        bind:filteredItems
        onSelectReference={selectItem}
      />
    {/snippet}
    {#snippet second()}
      <SplitView orientation="horizontal" showSecond={selectedItem !== undefined}>
        {#snippet first()}
          <!-- scatter on top, bar charts below -->
          <SplitView orientation="vertical" percentSplit={10}>
            {#snippet first()}
              <InfoPanel
                layout="compact"
                item={detailItem}
                emptyTitle={'Hover a point or bar…'}
                emptyHint={'Hover to show a document\'s scores. Select it to pin that info here and open the document view.'}
                headerText={'Document Detail'}
              />
            {/snippet}
            {#snippet second()}
            <SplitView orientation="vertical" title1="Document Map" title2="Document-level Theme Scores" bind:size1={panelSizes[PANELS.SCATTER_PLOT]} bind:size2={panelSizes[PANELS.PARALLEL_COORDINATED]}>
              {#snippet first()}
                <ShadedContourScatterPlot 
                  bind:size={panelSizes[PANELS.SCATTER_PLOT]}
                  onSelectItem={onSelectItem}
                  onHoverItem={(item) => { console.log('2 app:', item?.id); hoveredItem = item; }}
                  selectableItems={listItems}
                  {visibleIds}
                  highlightedItem={hoveredBarItem}
                  {selectedItem}
                  onLassoSelect={(items) => (lassoItems = items)}
                  {lassoItems}
                              
                />
              {/snippet}
              {#snippet second()}
                <ThemeComparisonChart
                  checkedGroups={shownGroups}
                  size={panelSizes[PANELS.PARALLEL_COORDINATED]}
                  onHoverBar={(item) => (hoveredBarItem = item)}
                  onBrushSelect={(items) => (lassoItems = items)}  
                  {onSelectItem}
                  {selectedItem}
                  {hoveredItem}
                  {lassoItems}
                />
              {/snippet}
            </SplitView>
          {/snippet}
        </SplitView>
        {/snippet}
        {#snippet second()}
        {#if selectedItem}
            <!-- small multiples on top, reader below -->
            <SplitView orientation="vertical" title1={`Snippet-level Theme Scores (${snippetCount} Snippet${snippetCount > 1 ? 's' : ''})`} title2="Document Reader" percentSplit={20} bind:size1={panelSizes[PANELS.SMALL_MULTIPLE]} bind:size2={panelSizes[PANELS.READER]}>
              {#snippet first()}
                <SnippetLevelThemeScores
                  bind:size={panelSizes[PANELS.SMALL_MULTIPLE]}
                  bind:snippetCount={snippetCount}
                  {selectedItem}
                />
              {/snippet}
              {#snippet second()}
                <PDFViewer url={pdfLink} />
              {/snippet}
            </SplitView>
            {/if}
            {/snippet}
    </SplitView>
  {/snippet}
  </SplitView>
</section>

<Spacer height={`${margin}px`}/>
