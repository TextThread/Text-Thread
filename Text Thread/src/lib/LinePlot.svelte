<script lang='ts'>
  import * as d3 from "d3";

  interface Props { 
    data: number[],
    width?: number,
    height?: number,
    marginTop?: number,
    marginRight?: number,
    marginBottom?: number,
    marginLeft?: number,
  };

  const { 
    data,
    width = 640, 
    height = 400,
    marginTop = 20,
    marginRight = 20,
    marginBottom = 30,
    marginLeft = 40
  }: Props = $props();

  let gx = $state<SVGGElement>();
  let gy = $state<SVGGElement>();

  const yDomain = $derived.by(() => {
    const extent = d3.extent(data);
    // Narrow the union: if either value is undefined, data is empty
    if (extent[0] == null || extent[1] == null) {
      return [0, 1] as const;
    }
    return extent;
  });

  let x = $derived(d3.scaleLinear([0, data.length - 1], [marginLeft, width - marginRight]));
  let y = $derived(d3.scaleLinear(yDomain, [height - marginBottom, marginTop]));
  let line = $derived(d3.line((d, i) => x(i), y));

  $effect(() => {
      if (!gy) return;
      d3.select(gy).call(d3.axisLeft(y));
  })

  $effect(() => {
      if (!gx) return;
      d3.select(gx).call(d3.axisBottom(x));
  })
</script>

<svg {width} {height}>
  <g bind:this={gx} transform="translate(0,{height - marginBottom})" />
  <g bind:this={gy} transform="translate({marginLeft},0)" />
  <path fill="none" stroke="currentColor" stroke-width="1.5" d={line(data)} />
  <g fill="white" stroke="currentColor" stroke-width="1.5">
    {#each data as d, i (i)}
      <circle cx={x(i)} cy={y(d)} r="2.5" />
    {/each}
  </g>
</svg>
