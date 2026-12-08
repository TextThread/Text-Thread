<script lang="ts">
    import type { Theme, ListItem } from "../types";
    import { themes, mode } from '../state-data.svelte'

    interface Props {
        items?: ListItem[];
    }

    interface FilterState<T> {
        id: number;
        field: T;
        selectedOption: string | undefined;
        threshold: number | undefined; // one of 0, 0.25, 0.5, 0.75, 1
        direction: "above" | "below" | undefined;
    }

    interface SortState {
        sortType: "reference" | "theme" | undefined;
        sortReference: ListItem | undefined;
        sortTheme: Theme | undefined;
    }

    const THRESHOLDS = [0, 0.25, 0.5, 0.75, 1];

    let {
        items = $bindable([]),
    }: Props = $props();

    // ---------- filter state ----------

    $inspect(themes);

    let fields = $derived(themes);
    let filters = $state<FilterState<Theme[]>[]>([]);
    $inspect(filters);
    let filter = $state("");
    let filterActive = $state(true);
    let currentFilterId = $state(0);
    let nextFilterId = $derived(currentFilterId+1);
    let sortState: SortState = $state({ sortType: undefined, sortReference: undefined, sortTheme: undefined });

    function addFilter() {
        const field = themes[0];
        if (!field) return;

        filters.push({ id: nextFilterId, field: [field], selectedOption: undefined, threshold: undefined, direction: undefined });
        currentFilterId++;
    }

    function removeFilter(i: number) {
        filters.splice(i, 1);
    }

    function setThreshold(i: number, t: number | undefined) {
        filters[i].threshold = filters[i].threshold == t ? undefined : t;
    }

    function setDirection(i: number, dir: "above" | "below" | undefined) {
        filters[i].direction = filters[i].direction == dir ? undefined : dir;
    }

    function setField(i: number, selectedOption: string) {
        filters[i].selectedOption = selectedOption;
    }

    function normalize(v: number, lo = 0, hi = 1) {
        return Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    }

    function setSortState(sortType: 'theme' | 'reference', selectedOption: string = '') {
        sortState.sortType = sortType;

        if (selectedOption == '') {
            return;
        }

        if (sortState.sortType == 'theme') {
            const themeId = selectedOption;
            const selectedTheme = themes.find((t) => t.id == themeId);
            sortState.sortTheme = selectedTheme;
            
            return;
        }

        // Sort state is reference
        const listItemId = selectedOption;
        const selectedListItem = items.find((i) => i.id == listItemId);
        sortState.sortReference = selectedListItem;
    }

    function resetSort() {
        sortState = { sortType: undefined, sortTheme: undefined, sortReference: undefined };
    }

    // ---------- filtering ----------

    /** min-max normalize all item values per field, once, per items change. */
    const ranges = $derived.by(() => {
        const r: Record<string, { lo: number; hi: number }> = {};
        for (const f of fields) {
            let lo = Infinity,
                hi = -Infinity;
            for (const it of items) {
                // const v = it.values?[f.key];
                // if (v === undefined) continue;
                // lo = Math.min(lo, v);
                // hi = Math.max(hi, v);
            }
            if (lo === Infinity) {
                lo = 0;
                hi = 1;
            }
            if (hi - lo < 1e-9) {
                lo = 0;
                hi = 1;
            }
            r[f.id] = { lo, hi };
        }
        return r;
    });

    const passes = $derived.by(() => {
        const out = new Set<string | number>();
        outer: for (const it of items) {
            if (!filterActive || filters.length === 0) {
                out.add(it.id);
                continue;
            }
            for (const fl of filters) {
                const v = 1;
                // const v = it.values?[fl.field.key];
                // if (v === undefined) continue outer; // missing value → fails
                const rng = ranges[fl.id];
                const norm = normalize(v, rng.lo, rng.hi);
                const ok =
                    fl.threshold !== undefined &&
                    fl.direction !== undefined &&
                    fl.direction === "above"
                        ? norm >= fl.threshold
                        : norm <= fl.threshold!;
                if (!ok) continue outer;
            }
            out.add(it.id);
        }
        return out;
    });

    const visibleItems = $derived(items.filter((it) => passes.has(it.id)));
    const checkedCount = $derived(items.filter((i) => i.checked).length);

    // Bar thickness in px: 1px per bar as requested
    const BAR_W = 4;
    const GAP = 0;

    const filtered = $derived(
        items.filter((item) =>
            item.name.toLowerCase().includes(filter.trim().toLowerCase()),
        ),
    );

    const filteredSorted = $derived.by(() => {
        if (sortState.sortType == undefined) {
            return filtered;
        }

        if (sortState.sortType == "theme") {
            const sortStateIndex = sortState.sortTheme?.index;

            if (sortStateIndex == undefined) {
                return filtered;
            }

            $inspect(sortState);
            return filtered.toSorted((filtered1, filtered2) => {
                return filtered2.themeScores![sortStateIndex] - filtered1.themeScores![sortStateIndex];
            });
        }

        // Sort state is reference
        const cosineDistance = (x: number[], y: number[]) => {
            if (x.length != y.length) {
                return 0;
            }
            
            const xMagnitude = x.reduce((m, n) => m + n);
            const yMagnitude = y.reduce((m, n) => m + n);
            const dot = (a: number[], b: number[]) => a.map((x, i) => a[i] * b[i]).reduce((m, n) => m + n);
            return dot(x, y) / (xMagnitude * yMagnitude);
        }
        const referenceThemeScores = sortState.sortReference?.themeScores;

        if (referenceThemeScores == undefined)
        {
            return filtered;
        }

        filtered.toSorted((filtered1, filtered2) => {
            const f1Distance = cosineDistance(filtered1.themeScores!, referenceThemeScores);
            const f2Distance = cosineDistance(filtered2.themeScores!, referenceThemeScores);

            return f1Distance - f2Distance;
        });
    });

    function toggle(item: ListItem) {
        item.checked = !item.checked;
    }

    function view(item: ListItem) {
        const h = 16;
        const w = (item.themeScores?.length ?? 0) * (BAR_W + GAP);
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
    {#if sortState.sortType == undefined}
        <div
        class="segment"
        aria-label="Set sort type"
    >
            <button
                class="seg-btn"
                onclick={() => setSortState('reference')}
            >
                Sort by reference
            </button>
            <button
                class="seg-btn"
                onclick={() => setSortState('theme')}
            >
                Sort by themes
            </button>
    </div>
    {:else if sortState.sortType == 'theme'}
        <div class="filter-row">
            <select
                class="field-select"
                value={sortState.sortTheme}
                onchange={(e) => setSortState('theme', e.currentTarget.value)}
                aria-label="Sort field"
            >
                {#each themes as t (t.id)}
                    <option value={t.id}>{t.themeName}</option>
                {/each}
            </select>
            <button
                class="remove"
                onclick={() => resetSort()}
                aria-label="Reset sort"
                title="Reset sort">✕</button
            >
        </div>
    {:else if sortState.sortType == 'reference'}
        <div class="filter-row">
            <select
                class="field-select"
                value={sortState.sortTheme}
                onchange={(e) => setSortState('reference', e.currentTarget.value)}
                aria-label="Sort field"
            >
                {#each filtered as f (f.id)}
                    <option value={f.id}>{f.name}</option>
                {/each}
            </select>
            <button
                class="remove"
                onclick={() => resetSort()}
                aria-label="Reset sort"
                title="Reset sort">✕</button
            >
        </div>
    {/if}

    {#if filters.length === 0}            
        <div
            class="segment"
            aria-label="Add filters"
        >
                <button
                    class="seg-btn"
                    onclick={addFilter}
                >
                    Filter by themes
                </button>
        </div>
    {:else}
    <div class="filters" class:disabled={!filterActive}>
        {#each filters as fl, i (i)}
            <div class="filter-row">
                <select
                    class="field-select"
                    value={fl.id}
                    onchange={(e) => setField(i, e.currentTarget.value)}
                    aria-label="Filter field"
                >
                    {#each fields as f (f.id)}
                        <option value={f.index}>{f.themeName}</option>
                    {/each}
                </select>

                <div
                    class="segment"
                    role="radiogroup"
                    aria-label="Threshold"
                >
                    {#each THRESHOLDS as t (t)}
                        <button
                            class="seg-btn"
                            disabled={fl.selectedOption == undefined}
                            class:active={fl.threshold === t}
                            onclick={() => setThreshold(i, t)}
                            aria-pressed={fl.threshold === t}
                        >
                            {t}
                        </button>
                    {/each}
                </div>
                <div class="and">and</div>
                <div
                    class="segment"
                    role="radiogroup"
                    aria-label="Direction"
                >
                    <button
                        class="seg-btn"
                        disabled={fl.threshold === undefined}
                        class:active={fl.direction === "below"}
                        onclick={() => setDirection(i, "below")}
                        aria-pressed={fl.direction === "below"}
                        >Below</button
                    >
                    <button
                        class="seg-btn"
                        disabled={fl.threshold === undefined}
                        class:active={fl.direction === "above"}
                        onclick={() => setDirection(i, "above")}
                        aria-pressed={fl.direction === "above"}
                        >Above</button
                    >
                </div>

                <button
                    class="remove"
                    onclick={() => removeFilter(i)}
                    aria-label="Remove filter"
                    title="Remove filter">✕</button
                >
            </div>
        {/each}

        <div class="add-row">
            <button
                class="add"
                onclick={addFilter}
                aria-label="Add filter"
                title="Add filter"
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                >
                    <path d="M12 5v14M5 12h14" />
                </svg>
            </button>
        </div>
    </div>

    <label class="toggle-row">
        <span class="toggle-label">Filters {#if filterActive}are active{:else}are disabled{/if}</span>
        <input
            type="checkbox"
            bind:checked={filterActive}
            class="toggle-input"
            aria-label="Toggle all filters"
        />
        <span class="toggle-track"><span class="toggle-knob"></span></span>
    </label>
    {/if}

    <footer>
        {checkedCount}/{items.length} selected
    </footer>

    <div class="list-container">
        <ul class="list">
            {#each filteredSorted as item (`${item.id}${mode.selectableMode}`)}
                <li>
                    <button
                        class="row"
                        class:checked={item.checked}
                        onclick={() => toggle(item)}
                    >
                        <span class="checkbox" aria-hidden="true">
                            {#if item.checked}
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="3"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M5 13l4 4L19 7" />
                                </svg>
                            {/if}
                        </span>
                        <span class="label">{item.name}</span>
                        {#if item.themeScores && item.themeScores.length > 0}
                            <span
                                class="spark"
                                role="img"
                                aria-label="activity trend"
                            >
                                <svg width={view(item).w} height={view(item).h}>
                                    {#each item.themeScores as v, i}
                                        <rect
                                            x={i * (BAR_W + GAP)}
                                            y={barY(v, item.themeScores)}
                                            width={BAR_W}
                                            height={barH(v, item.themeScores)}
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
    </div>
</div>

<style>
    .panel {
        background: var(--bg);
        border: 1px solid var(--border);
        border-radius: 14px;
        padding: 12px;
        font-family: ui-sans-serif, system-ui, sans-serif;
        box-shadow: 0 4px 24px rgba(109, 74, 255, 0.06);
        height: -webkit-fill-available;
        max-width: 300px;
    }

    .filter-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        background: var(--bg);
        border: 1px solid #ecebf5;
        border-radius: 10px;
        padding: 8px 12px;
        margin-bottom: 8px;
    }

    .filter-bar:focus-within {
        border-color: var(--accent);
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

    .list-container {
        overflow-y: scroll;
        height: 100%;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 3px 5px;
        border: none;
        border-radius: 8px;
        background: transparent;
        cursor: pointer;
        font: inherit;
        color: var(--text);
        text-align: left;
        transition: background 0.15s ease;
    }

    .row:hover {
        background: #f7f6fc;
    }

    .row.checked {
        background: var(--hover);
    }

    .checkbox {
        width: 18px;
        height: 18px;
        border: 2px solid var(--border);
        border-radius: 5px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition:
            border-color 0.15s ease,
            background 0.15s ease;
    }

    .row.checked .checkbox {
        background: var(--accent);
        border-color: var(--accent);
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
        fill: var(--accent);
    }

    .spark rect {
        fill: var(--accent);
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
        color: var(--text);
        border-top: 1px solid var(--border-strong);
    }

    /* ---------- filter panel ---------- */

    .filters {
        background: var(--bg);
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 5px;
        margin-bottom: 8px;
    }

    .filters.disabled {
        opacity: 0.45;
        pointer-events: none;
    }

    .hint {
        font-size: 13px;
        color: #8a84a3;
    }

    .and {
        font-size: 13px;
    }

    .filter-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 4px;
        flex-wrap: nowrap;
    }

    .filter-row + .filter-row {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px dashed #e5e2f2;
    }

    .field-select {
        appearance: none;
        border: 1px solid #dcd8ee;
        background: var(--bg);
        border-radius: 8px;
        padding: 2px 26px 2px 10px;
        font: inherit;
        font-size: 13px;
        color: var(--text);
        cursor: pointer;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%238a84a3' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 10px center;
        min-width: 130px;
        width: 100%;
    }

    .field-select:focus {
        outline: none;
        border-color: var(--accent);
    }

    /* joined segmented pill with vertical dividers */
    .segment {
        display: inline-flex;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--bg);
        overflow: hidden;
        flex-shrink: 0;
    }

    .seg-btn {
        border: none;
        background: transparent;
        font: inherit;
        font-size: 12px;
        color: var(--text);
        padding: 2px 6px;
        cursor: pointer;
        transition:
            background 0.12s ease,
            color 0.12s ease;
        position: relative;
        white-space: nowrap;
    }

    .seg-btn:disabled {
        opacity: 40%;
        cursor: default;
    }

    .seg-btn:disabled:hover:not(.active) {
        background: transparent;
    }

    /* the vertical divider lines between segments */
    .seg-btn + .seg-btn {
        border-left: 1px solid #dcd8ee;
    }

    .seg-btn:hover:not(.active) {
        background: var(--hover);
    }

    .seg-btn.active {
        background: var(--accent);
        color: #fff;
    }

    .remove {
        border: none;
        background: transparent;
        color: #b0aac8;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        cursor: pointer;
        font-size: 11px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        margin-left: auto;
    }

    .remove:hover {
        background: var(--hover);
        color: var(--accent);
    }

    .add-row {
        display: flex;
        justify-content: center;
        padding-top: 8px;
    }

    .filters:has(.hint) .add-row {
        padding-top: 4px;
    }

    .add {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        border: none;
        background: var(--accent);
        color: #fff;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(109, 74, 255, 0.35);
    }

    .add svg {
        width: 14px;
        height: 14px;
    }

    .add:hover {
        background: var(--accent-hover);
    }

    /* ---------- master toggle ---------- */

    .toggle-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 2px 2px 10px;
        cursor: pointer;
        user-select: none;
    }

    .toggle-label {
        font-size: 12px;
        color: #8a84a3;
    }

    .toggle-input {
        position: absolute;
        opacity: 0;
        width: 1px;
        height: 1px;
    }

    .toggle-track {
        width: 34px;
        height: 20px;
        background: var(--bg);
        border-radius: 999px;
        position: relative;
        transition: background 0.15s ease;
        margin-left: auto;
    }

    .toggle-knob {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 16px;
        height: 16px;
        background: var(--bg);
        border-radius: 50%;
        transition: transform 0.15s ease;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    }

    .toggle-input:checked + .toggle-track {
        background: var(--accent);
    }

    .toggle-input:checked + .toggle-track .toggle-knob {
        transform: translateX(14px);
    }

    .toggle-input:focus-visible + .toggle-track {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
</style>
