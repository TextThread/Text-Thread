<script lang="ts">
  let { name, href, svgHref = null, imageSrc = null } = $props();
</script>

<a {href} target="_blank" rel="noreferrer">
    {#if svgHref}
    <svg class="button-icon" role="presentation" aria-hidden="true">
        <use href={svgHref}></use>
    </svg>
    {:else if imageSrc}
    <img class="button-icon" src={imageSrc} alt="" />
    {/if}
    {name}
</a>

<style>
@import './button.css';
</style>
