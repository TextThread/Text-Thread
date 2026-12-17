<!-- SplitView.svelte -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Size } from '../types';
  import { ElementRect } from "runed";


  interface Props {
    size1?: Size;
    size2?: Size;
    orientation?: 'horizontal' | 'vertical';
    first: Snippet;
    second?: Snippet;
    showSecond?: bool;
    percentSplit?: number;
    title1?: string;
    title2?: string;
  }

  let { 
    size1 = $bindable({ height: 0, width: 0}),
    size2 = $bindable({ height: 0, width: 0}),
    orientation = 'horizontal',
    first,
    second,
    showSecond = true,
    percentSplit = 50,
    title1,
    title2,
  }: Props = $props();

  class Panel {
    #first: boolean;

    set width(value: number)
    {
      if ((this.#first && !swapped) || (!this.#first && swapped))
      {
        size1 = { ...size1, width: value };
        // size1.width = value;
      }
      else
      {
        size2 = { ...size2, width: value };
        // size2.width = value;
      }
    }
    
    set height(value: number)
    {
      if ((this.#first && !swapped) || (!this.#first && swapped))
      {
        size1 = { ...size1, height: value };
        // size1.height = value;
      }
      else
      {
        size2 = { ...size2, height: value };
        // size2.height = value;
      }
    }

    constructor(first:boolean)
    {
      this.#first = first;
    }
  }

  let divider = $state<HTMLDivElement | undefined>(undefined);
  let toolbar = $state<HTMLDivElement | undefined>(undefined);
  const dividerRect = new ElementRect(() => divider);
  const toolbarRect = new ElementRect(() => toolbar);
  let dividerToolBarPosition = $derived.by(() => {
    let position = { x: dividerRect.current?.x, y: dividerRect.current?.y };
    
    if (orientation === 'horizontal' && position?.y) {
      position.y += (dividerRect.current?.height ?? 0) / 2;
    } else if (orientation === 'vertical' && position?.x) {
      position.x += (dividerRect.current?.width ?? 0) / 2;
    }
    position.x -= toolbarRect.current.width / 2;
    position.y -= toolbarRect.current.height / 2;

    return position;
  });
  let panel1 = new Panel(true);
  let panel2 = new Panel(false);

  const MIN_PCT = 10;
  let containerEl: HTMLElement;
  let firstSize = $state(percentSplit);
  let swapped = $state(false);
  let dragging = $state(false);

  const onSwap = () => {
    swapped = !swapped;
    const size1Temp = size1;
    size1 = size2;
    size2 = size1Temp;
  }

  const onReset = () => {
    firstSize = 50;
    swapped = false;
  }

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

<div class="split" bind:this={containerEl} data-orientation={orientation} >
  <div class="pane" style="flex: {firstSize} 1 0%;">
    {#if title1}<div class="pane-title">{title1}</div>{/if}
    <div class="pane-body" bind:clientHeight={panel1.height} bind:clientWidth={panel1.width}>
      {@render first()}
    </div>
  </div>
  
  {#if showSecond}
  <div
    class="divider"
    class:dragging
    data-orientation={orientation}
    role="separator"
    aria-orientation={orientation === 'horizontal' ? 'vertical' : 'horizontal'}
    title="Drag to resize · double-click to swap"
    onpointerdown={onPointerDown}
    // ondblclick={onSwap}
    bind:this={divider}
  ></div>

    <div class="pane" style="flex: {100 - firstSize} 1 0%;">
    {#if title2}<div class="pane-title">{title2}</div>{/if}
    <div class="pane-body" bind:clientHeight={panel2.height} bind:clientWidth={panel2.width}>
      {@render second?.()}
    </div>
  </div>
  {/if}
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

  .pane-title {
    flex: 0 0 auto;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    border-bottom: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .pane-body {
    flex: 1 1 0;
    min-height: 0; /* without this the body can't shrink below its content and overflows */
    min-width: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
</style>