<script lang='ts'>
    let { height } = $props();
</script>

<section style:height={height} id="spacer"></section>

<style>
    #spacer {
        border-top: 1px solid var(--border);
        @media (max-width: 1024px) {
            height: 48px;
        }
    }
</style>
