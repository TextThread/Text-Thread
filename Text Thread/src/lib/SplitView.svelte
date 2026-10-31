<!-- SplitView.svelte -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    orientation?: 'horizontal' | 'vertical';
    first: Snippet;
    second: Snippet;
  }
  let { orientation = 'horizontal', first, second }: Props = $props();

  const MIN_PCT = 10;
  let containerEl: HTMLElement;
  let firstSize = $state(50);
  let swapped = $state(false);
  let dragging = $state(false);

  function onPointerDown(e: PointerEvent) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    dragging = true;

    const axis = orientation === 'horizontal' ? 'clientX' : 'clientY';
    const startPos = e[axis];
    const startSize = firstSize;
    const totalPx = orientation === 'horizontal'
      ? containerEl.clientWidth
      : containerEl.clientHeight;

    const onMove = (ev: PointerEvent) => {
      const delta = ((ev[axis] - startPos) / totalPx) * 100;
      firstSize = Math.min(100 - MIN_PCT, Math.max(MIN_PCT, startSize + delta));
    };

    const finish = () => {
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', finish);
      el.removeEventListener('pointercancel', finish);
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
  }
</script>

<div class="split" bind:this={containerEl} data-orientation={orientation}>
  <div class="pane" style="flex: {firstSize} 1 0%;">
    <div class="pane-toolbar">
        <button onclick={() => swapped = !swapped} title="Swap panels">⇄</button>
        <button onclick={() => { firstSize = 50; swapped = false }} title="Reset">⟲</button>
    </div>
    {#if swapped}{@render second()}{:else}{@render first()}{/if}
  </div>

  <div
    class="divider"
    class:dragging
    data-orientation={orientation}
    role="separator"
    aria-orientation={orientation === 'horizontal' ? 'vertical' : 'horizontal'}
    tabindex="0"
    title="Drag to resize · double-click to swap"
    onpointerdown={onPointerDown}
    ondblclick={() => (swapped = !swapped)}
  ></div>

  <div class="pane" style="flex: {100 - firstSize} 1 0%;">
   <div class="pane-toolbar">
        <button onclick={() => swapped = !swapped} title="Swap panels">⇄</button>
        <button onclick={() => { firstSize = 50; swapped = false }} title="Reset">⟲</button>
    </div>
    {#if swapped}{@render first()}{:else}{@render second()}{/if}
  </div>
</div>

<style>
  .split { display: flex; width: 100%; height: 100%; overflow: hidden; }
  .split[data-orientation='horizontal'] { flex-direction: row; }
  .split[data-orientation='vertical'] { flex-direction: column; }

  .pane { min-width: 120px; min-height: 80px; overflow: hidden; }

  .divider { flex: 0 0 4px; background: #ccc; z-index: 10; }
  .divider:hover, .divider.dragging { background: #6d4aff; }
  .divider[data-orientation='horizontal'] { cursor: col-resize; }
  .divider[data-orientation='vertical'] { cursor: row-resize; }

  .pane {
  display: flex;
  flex-direction: column;
    }
    .pane-toolbar {
    display: flex;
    gap: 4px;
    padding: 4px;
    background: #f5f5f5;
    border-bottom: 1px solid #ddd;
    }
    .pane-toolbar button {
    background: none;
    border: 1px solid #ccc;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    }
    .pane-toolbar button:hover {
    background: #6d4aff;
    color: white;
    }
</style>