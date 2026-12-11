<script lang="ts">
  interface Props {
    name: string;
    href: string | undefined;
    onClick: () => void;
    class: string;
  }

  let { name, href = undefined, onClick = () => {} }: Props = $props();
</script>

{#if href}
<a {href} target="_blank" rel="noreferrer" class='button'>
    {name}
</a>
{:else}
<button onclick={onClick} class={'button'}>
    {name}
</button>
{/if}

<style>
  .button {
      color: var(--text-h);
      font-size: 16px;
      border-radius: 6px;
      background: var(--social-bg);
      display: flex;
      padding: 6px 12px;
      align-items: center;
      gap: 8px;
      text-decoration: none;
      transition: box-shadow 0.3s;
      cursor: pointer;

      &:hover {
          box-shadow: var(--shadow);
      }
      .button-icon {
          height: 18px;
          width: 18px;
      }
  }
</style>
