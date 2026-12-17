<script lang="ts">
  import { themes } from '../state-data.svelte'

  interface Props {
    item?: SelectableBase;
    emptyTitle: string;
    emptyHint: string;
    headerText: string;
    layout?: 'stack' | 'compact';
  }

  let { item, emptyTitle, emptyHint, headerText, layout = 'stack' }: Props = $props();
</script>

  <!-- detail panel -->
<aside class="detail" class:compact={layout === 'compact'}>
    <div class="detail-heading">{headerText}</div>

    {#if item !== undefined}
        <div class="detail-title">{item.name}</div>
        <div class="lines">
        {#each themes as theme}
            <div class="line" class:hot={item === undefined}>
            <span>{theme.themeName}</span>
            <span class="val">{Math.round(item.themeScores?.[theme.index] * 100) / 100 ?? 0}</span>
            </div>
        {/each}
        </div>
    {:else}
        <div class="detail-title">{emptyTitle}</div>
        <div class="hint">{emptyHint}</div>
    {/if}
</aside>


<style>
  .detail {
    position: sticky;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 18px;
  }

  .detail-heading {
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text);
    margin-bottom: 8px;
  }

  .detail-title {
    font-size: 17px;
    font-weight: 700;
    margin-bottom: 12px;
    min-height: 26px;
  }

  .lines { display: flex; flex-direction: column; gap: 2px; }

  .line {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    gap: 10px;
    font-size: 13.5px;
    padding: 6px 8px;
    border-radius: 6px;
  }
  .line.hot { background: #f1edff; }

  .line .val { font-variant-numeric: tabular-nums; font-weight: 600; }

  .hint { color: var(--text); font-size: 13px; }

    /* compact: fills a short, wide pane; theme scores flow in rows and the box scrolls if needed */
    .detail.compact {
    flex: 1 1 0;
    min-height: 0;
    overflow: auto;
    box-sizing: border-box;
    padding: 8px 14px;
    border-radius: 0;
    border: none;
  }

  .detail.compact .detail-heading { margin-bottom: 2px; }
  .detail.compact .detail-title { margin-bottom: 6px; min-height: 0; }
  .detail.compact .lines {
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2px 18px;
  }
  .detail.compact .line { grid-template-columns: auto auto; padding: 2px 4px; }

  @media (max-width: 700px) {
    .wrap { grid-template-columns: 1fr; }
    .detail { position: static; }
  }
</style>