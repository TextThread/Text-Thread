<script lang="ts">
  interface Panel {
    id: string;
    title: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }

  let { cols = 12, rowHeight = 44, gap = 8, children } = $props();

  let containerEl = $state<HTMLDivElement>();
  let activeId = $state<string>('');

  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

  // call this with your own panel list from outside, or manage here:
  export const panels: Panel[] = $state([
    { id: 'chart',  title: 'Chart',  x: 0, y: 0, w: 5, h: 4 },
  ]);

  function overlaps(a: Panel, b: Panel) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // crude collision resolution: swap positions with what you landed on
  function resolveCollision(moved: Panel) {
    const hit = panels.find(p => p !== moved && overlaps(p, moved));
    if (hit) {
      const { x, y } = moved;
      moved.x = hit.x; moved.y = hit.y;
      hit.x = x;       hit.y = y;
    }
  }

  function startDrag(e: PointerEvent, panel: Panel, mode: string) {
    e.preventDefault();
    e.stopPropagation();
    activeId = panel.id;

    const startX = e.clientX, startY = e.clientY;
    const orig = { ...panel };
    const cellW = (containerEl?.clientWidth ?? 0 + gap) / cols;
    const cellH = rowHeight + gap;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (mode === 'move') {
        panel.x = clamp(Math.round(orig.x + dx / cellW), 0, cols - panel.w);
        panel.y = clamp(Math.round(orig.y + dy / cellH), 0, Infinity);
      } else { // resize
        panel.w = clamp(Math.round(orig.w + dx / cellW), 1, cols - panel.x);
        panel.h = clamp(Math.max(1, Math.round(orig.h + dy / cellH)), 1, 20);
      }
    };

    const onUp = () => {
      if (mode === 'move') resolveCollision(panel);
      activeId = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
</script>

<div class="grid" bind:this={containerEl} style="--cols: {cols}; --rh: {rowHeight}px; --gap: {gap}px">
  {#each panels as panel (panel.id)}
    <section
      class="panel"
      class:active={activeId === panel.id}
      style="grid-column: {panel.x + 1} / span {panel.w};
             grid-row: {panel.y + 1} / span {panel.h};
             z-index: {activeId === panel.id ? 10 : 1};"
    >
      <header onpointerdown={(e) => startDrag(e, panel, 'move')}>
        <span>{panel.title}</span>
      </header>
      <div class="content">
        {@render children(panel)}
      </div>
      <span class="resize" onpointerdown={(e) => startDrag(e, panel, 'resize')}></span>
    </section>
  {/each}
</div>

<style>
@import './container.css';
</style>