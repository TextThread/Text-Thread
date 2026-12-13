import type { Theme, ListItem } from '../types';

export interface SortState {
  sortType: 'reference' | 'theme' | undefined;
  sortReference: ListItem | undefined;
  sortTheme: Theme | undefined;
}

// One shared object. Always mutate its fields; never reassign it.
export const sortState: SortState = $state({
  sortType: undefined,
  sortReference: undefined,
  sortTheme: undefined,
});

export function clearSort() {
  sortState.sortType = undefined;
  sortState.sortReference = undefined;
  sortState.sortTheme = undefined;
}

/** Used by the bar chart's theme labels: click to sort by a theme, click again to clear. */
export function toggleThemeSort(theme: Theme) {
  if (sortState.sortType === 'theme' && sortState.sortTheme?.id === theme.id) {
    clearSort();
  } else {
    sortState.sortType = 'theme';
    sortState.sortTheme = theme;
  }
}

// Moved over from List.svelte unchanged.
const cosineDistance = (x: number[], y: number[]) => {
  if (x.length != y.length) return 0;
  const xMagnitude = x.reduce((m, n) => m + n);
  const yMagnitude = y.reduce((m, n) => m + n);
  const dot = (a: number[], b: number[]) => a.map((_, i) => a[i] * b[i]).reduce((m, n) => m + n);
  return dot(x, y) / (xMagnitude * yMagnitude);
};

/** Sort items by the shared sort state. Returns the input array unchanged when no sort is active. */
export function sortItems<T extends { themeScores?: number[] }>(
  items: T[],
  s: SortState = sortState
): T[] {
  if (s.sortType === 'theme') {
    const idx = s.sortTheme?.index;
    if (idx === undefined) return items;
    return items.toSorted((a, b) => (b.themeScores?.[idx] ?? 0) - (a.themeScores?.[idx] ?? 0));
  }

  if (s.sortType === 'reference') {
    const ref = s.sortReference?.themeScores;
    if (!ref) return items;
    return items.toSorted(
      (a, b) => cosineDistance(a.themeScores!, ref) - cosineDistance(b.themeScores!, ref)
    );
  }

  return items;
}