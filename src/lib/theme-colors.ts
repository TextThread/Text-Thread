import { themes } from '../state-data.svelte';

export const PALETTE = ['#6d4aff', '#00a6a0', '#e2574c', '#d98e04', '#3b7dd8', '#b04ac7'];

/** Color for a theme, by its position in the `themes` array (same order the scatter plot uses). */
export function themeColor(id: string | number): string {
  const i = themes.findIndex((t) => t.id === id);
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
}