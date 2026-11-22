<script lang="ts">
    import { mode } from "../state-data.svelte";
    import Button from "./Button.svelte";

    interface Props {
    }

    let { } = $props();

    const switchModes = () => {
        mode.selectableMode = mode.selectableMode === 'document' ? 'creator' : 'document';
    }
</script>
  
<div class="mode-button">
    <Button name={`Click here to switch modes, currently in ${mode.selectableMode} mode`} onClick={switchModes}/>
</div>
  
<style>
    .mode-button {
        position: absolute;
        margin: 7px;
        line-height: 1em;
        font-size: 0.7em;
        cursor: pointer;
    }

    .mode-button:hover {
        border-color: var(--accent-border);
        background: #f7f6fc;

    }
</style>
