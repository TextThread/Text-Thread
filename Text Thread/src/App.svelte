<script lang="ts">
  import Spacer from './lib/Spacer.svelte'
  import LinePlot from './lib/LinePlot.svelte'
  import SplitView from './lib/SplitView.svelte'
  import Panel from './lib/Panel.svelte'
  import { getLloomData } from './lib/lloom-data-parser.svelte'

  const margin = 50;
  const d = Array.from({length: 100}, (_, n) => Math.sin(n/(2*Math.PI)));
  $inspect(d);
  $inspect(getLloomData());

</script>

<Spacer height={`${margin}px`}/>
<div class="ticks"></div>

<section
  style:height={`calc(100vh - ${2 * margin + 2}px)`}
  style:width={`calc(100vw - ${2 * margin + 2}px)`}
  style:align-self='center'
>
  <SplitView orientation="vertical">
    {#snippet first()}<Panel />{/snippet}
    {#snippet second()}<SplitView orientation="horizontal">
      {#snippet first()}<Panel />{/snippet}
      {#snippet second()}<LinePlot data={d}/>{/snippet}
    </SplitView>
    {/snippet}
  </SplitView>
</section>

<div class="ticks"></div>
<Spacer height={`${margin}px`}/>
