import type { PatternCell } from "../../types/pattern";

export function countColors(cells: PatternCell[][]): Record<string, number> {
  return cells.reduce<Record<string, number>>((counts, row) => {
    for (const cell of row) {
      counts[cell.colorId] = (counts[cell.colorId] ?? 0) + 1;
    }

    return counts;
  }, {});
}
