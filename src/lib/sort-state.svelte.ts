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

// True cosine distance: 1 - cos(angle). 0 = same direction, 1 = orthogonal, 2 = opposite.
const cosineDistance = (x: number[], y: number[]) => {
    if (x.length !== y.length) return 2; // incomparable: sort to the end
    let dot = 0, nx = 0, ny = 0;
    for (let i = 0; i < x.length; i++) {
      dot += x[i] * y[i];
      nx += x[i] * x[i];
      ny += y[i] * y[i];
    }
    const denom = Math.sqrt(nx) * Math.sqrt(ny);
    return denom === 0 ? 1 : 1 - dot / denom; // a zero vector has no direction
  };

  const euclideanDistance = (x: number[], y: number[]) => {
    if (x.length !== y.length) return Infinity; // incomparable: sort to the end
    let sum = 0;
    for (let i = 0; i < x.length; i++) sum += (x[i] - y[i]) ** 2;
    return Math.sqrt(sum);
  };

/** Sort items by the shared sort state. Returns the input array unchanged when no sort is active. */
export function sortItems<T extends { id: string | number; themeScores?: number[] }>(
  items: T[],
  s: SortState = sortState
): T[] {
  if (s.sortType === 'theme') {
    const idx = s.sortTheme?.index;
    if (idx === undefined) return items;
    return items.toSorted((a, b) => (b.themeScores?.[idx] ?? 0) - (a.themeScores?.[idx] ?? 0));
  }

  if (s.sortType === 'reference') {
    const ref = s.sortReference;
    if (!ref?.themeScores) return items;

    // compute each distance once rather than inside the comparator
    const dist = new Map(
      items.map((it) => [it.id, it.themeScores ? euclideanDistance(it.themeScores, ref.themeScores!) : Infinity])
    );

    return items.toSorted((a, b) => {
      if (a.id === ref.id) return -1; // reference always first
      if (b.id === ref.id) return 1;
      return dist.get(a.id)! - dist.get(b.id)!; // then ascending distance
    });
  }

  return items;
}