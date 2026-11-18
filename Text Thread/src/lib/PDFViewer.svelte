 <script lang="ts">
    import { PDFViewer } from '@embedpdf/viewer-svelte';

    
  interface Props {
    url: string;
  }
  let { 
    url
  }: Props = $props();

  </script>
  
  <PDFViewer src={url} style="height: 100vh" />
