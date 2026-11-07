<script lang="ts">
    export interface ListItem {
      id: string | number;
      label: string;
      checked: boolean;
      /** Tiny data series for the right-aligned micro bar chart */
      values?: number[];
    }
  
    let {
      items = $bindable([] as ListItem[]),
    }: { items?: ListItem[] } = $props();
  
    let filter = $state('');
  
    // Bar thickness in px: 1px per bar as requested
    const BAR_W = 4;
    const GAP = 0;
  
    const filtered = $derived(
      items.filter((item) =>
        item.label.toLowerCase().includes(filter.trim().toLowerCase())
      )
    );
  
    const checkedCount = $derived(items.filter((i) => i.checked).length);
  
    function toggle(item: ListItem) {
      item.checked = !item.checked;
    }
  
    function view(item: ListItem) {
      const h = 16;
      const w = (item.values?.length ?? 0) * (BAR_W + GAP);
      return { w, h };
    }
  
    function barY(v: number, values: number[]) {
      const max = Math.max(...values, 1);
      const h = 16;
      const bh = Math.max(1, Math.round((v / max) * (h - 2)));
      return h - bh;
    }
  
    function barH(v: number, values: number[]) {
      const max = Math.max(...values, 1);
      return Math.max(1, Math.round((v / max) * 14));
    }
  </script>
  
  <div class="panel">
    <div class="filter-bar">
      <svg
        class="icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M21 21l-4.35-4.35" />
        <circle cx="11" cy="11" r="7" />
      </svg>
      <input
        type="text"
        placeholder="Filter…"
        bind:value={filter}
        aria-label="Filter items"
      />
    </div>
  
    <ul class="list">
      {#each filtered as item (item.id)}
        <li>
          <button class="row" class:checked={item.checked} onclick={() => toggle(item)}>
            <span class="checkbox" aria-hidden="true">
              {#if item.checked}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </span>
            <span class="label">{item.label}</span>
            {#if item.values && item.values.length > 0}
              <span class="spark" role="img" aria-label="activity trend">
                <svg width={view(item).w} height={view(item).h}>
                  {#each item.values as v, i}
                    <rect
                      x={i * (BAR_W + GAP)}
                      y={barY(v, item.values)}
                      width={BAR_W}
                      height={barH(v, item.values)}
                    />
                  {/each}
                </svg>
              </span>
            {/if}
          </button>
        </li>
      {:else}
        <li class="empty">No matches</li>
      {/each}
    </ul>
  
    <footer>
      {checkedCount}/{items.length} selected
    </footer>
  </div>
  
  <style>
    .panel {
      background: #ffffff;
      border: 1px solid #ecebf5;
      border-radius: 14px;
      padding: 12px;
      font-family: ui-sans-serif, system-ui, sans-serif;
      box-shadow: 0 4px 24px rgba(109, 74, 255, 0.06);
      height: -webkit-fill-available;
    }
  
    .filter-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #f7f6fc;
      border: 1px solid #ecebf5;
      border-radius: 10px;
      padding: 8px 12px;
      margin-bottom: 8px;
    }
  
    .filter-bar:focus-within {
      border-color: var(--theme-color);
    }
  
    .icon {
      width: 16px;
      height: 16px;
      color: #9b93b8;
      flex-shrink: 0;
    }
  
    input {
      border: none;
      outline: none;
      background: transparent;
      width: 100%;
      font-size: 14px;
      color: #1f1b33;
    }
  
    input::placeholder {
      color: #9b93b8;
    }
  
    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  
    .row {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: none;
      border-radius: 8px;
      background: transparent;
      cursor: pointer;
      font: inherit;
      color: #1f1b33;
      text-align: left;
      transition: background 0.15s ease;
    }
  
    .row:hover {
      background: #f7f6fc;
    }
  
    .row.checked {
        background: #e7e6ec
    }
  
    .checkbox {
      width: 18px;
      height: 18px;
      border: 2px solid #d4d0e8;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
  
    .row.checked .checkbox {
      background: var(--theme-color);
      border-color: var(--theme-color);
      color: #fff;
    }
  
    .checkbox svg {
      width: 12px;
      height: 12px;
    }
  
    .label {
      font-size: 14px;
      /* margin-left:auto pushes .spark to the far right */
      margin-right: auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  
    .spark {
      margin-left: auto;
      flex-shrink: 0;
      opacity: 0.85;
    }
  
    .row.checked .spark rect {
        filter: brightness(80%);
        fill: var(--theme-color);
    }
  
    .spark rect {
      fill: var(--theme-color);
      shape-rendering: crispEdges;
    }
  
    .empty {
      padding: 16px 10px;
      text-align: center;
      font-size: 13px;
      color: #9b93b8;
    }
  
    footer {
      margin-top: 8px;
      padding: 6px 10px 2px;
      font-size: 12px;
      color: #9b93b8;
      border-top: 1px solid #f0eff8;
    }
  </style>
  