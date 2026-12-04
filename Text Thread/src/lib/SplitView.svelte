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
    second: Snippet;
    percentSplit?: number;
  }

  let { 
    size1 = $bindable({ height: 0, width: 0}),
    size2 = $bindable({ height: 0, width: 0}),
    orientation = 'horizontal',
    first,
    second,
    percentSplit = 50,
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
  <div class="pane" style="flex: {firstSize} 1 0%;" bind:clientHeight={panel1.height} bind:clientWidth={panel1.width}>
    {#if swapped}{@render second()}{:else}{@render first()}{/if}
  </div>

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
  <!-- <div
    class="pane-toolbar"
    class:swapped={swapped}

    style:left={`${dividerToolBarPosition.x}px`}
    style:top={`${dividerToolBarPosition.y}px`}
    bind:this={toolbar}
  >
    <button onclick={onSwap} title="Swap panels">⇄</button>
    <button onclick={onReset} title="Reset">⟲</button>
</div> -->

  <div class="pane" style="flex: {100 - firstSize} 1 0%;" bind:clientHeight={panel2.height} bind:clientWidth={panel2.width}>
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
  .divider:hover + .pane-toolbar, .divider.dragging + .pane-toolbar {
    display: flex;
  }

  .pane {
    display: flex;
    flex-direction: column;
  }
  .pane-toolbar {
    display: none;
    gap: 4px;
    padding: 4px;
    background: #f5f5f5;
    border-bottom: 1px solid #ddd;
    align-self: center;
    position: absolute;
    z-index: 100;
    right: 50%;
    width: fit-content;
    background-color: var(--bg);
  }
  .pane-toolbar button {
    background: none;
    border: 1px solid #ccc;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    height: 30px;
  }
  .pane-toolbar button:hover {
    background: #6d4aff;
    color: white;
  }
.pane-toolbar:hover {
  display: flex;
}
</style>