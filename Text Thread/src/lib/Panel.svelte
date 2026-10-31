<!-- PanelA.svelte -->
<div class="panel panel-a">
  <div class="panel-header">
    <span>Panel A</span>
    <button title="Close">×</button>
  </div>
  <div class="panel-content">
    <p>This is Panel A content</p>
  </div>
</div>

<style>
  .panel {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .panel-header {
    padding: 8px 12px;
    background: #f0f0f0;
    border-bottom: 1px solid #ddd;
    display: flex;
    justify-content: space-between;
  }
  .panel-content {
    flex: 1;
    padding: 12px;
    overflow: auto;
  }
</style>