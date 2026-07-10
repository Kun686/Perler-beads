import type { BeadColor } from "../../types/bead";
import type { PatternCell } from "../../types/pattern";
import type { GridSample } from "../../types/processing";
import { findNearestPerceptualColor } from "../color/lab";
import { countColors } from "./countColors";

export type CartoonCleanupOptions = {
  smallColorMergeCount: number;
  isolatedCleanupCount: number;
};

type Point = { x: number; y: number };

export function cleanupCartoonPattern(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[],
  options: CartoonCleanupOptions
): PatternCell[][] {
  const area = cells.length * (cells[0]?.length ?? 0);
  const rareLimit =
    options.smallColorMergeCount > 0
      ? options.smallColorMergeCount
      : adaptiveRareLimit(area);
  const islandLimit =
    options.isolatedCleanupCount > 0
      ? options.isolatedCleanupCount
      : adaptiveIslandLimit(area);
  const rareMerged = mergeUnprotectedRareColors(
    cells,
    samples,
    palette,
    rareLimit,
    options.smallColorMergeCount <= 0
  );

  return mergeUnprotectedIslands(
    rareMerged,
    samples,
    palette,
    islandLimit,
    options.isolatedCleanupCount <= 0
  );
}

function mergeUnprotectedRareColors(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[],
  threshold: number,
  preserveProtected: boolean
): PatternCell[][] {
  const counts = countColors(cells);
  const commonColors = palette.filter((color) => (counts[color.id] ?? 0) >= threshold);

  if (commonColors.length === 0) {
    return cloneCells(cells);
  }

  const pointsByColor = collectPointsByColor(cells);
  const replacements = new Map<string, BeadColor>();

  for (const color of palette) {
    const count = counts[color.id] ?? 0;
    const points = pointsByColor.get(color.id) ?? [];

    if (
      count <= 0 ||
      count >= threshold ||
      (preserveProtected &&
        points.some((point) => isProtectedEvidence(samples[point.y]?.[point.x])))
    ) {
      continue;
    }

    replacements.set(color.id, findNearestPerceptualColor(color.rgb, commonColors));
  }

  return cells.map((row) =>
    row.map((cell) => {
      const replacement = replacements.get(cell.colorId);
      return replacement ? recolorCell(cell, replacement) : { ...cell };
    })
  );
}

function mergeUnprotectedIslands(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[],
  threshold: number,
  preserveProtected: boolean
): PatternCell[][] {
  const paletteById = new Map(palette.map((color) => [color.id, color]));
  const visited = new Set<string>();
  const replacements = new Map<string, BeadColor>();

  for (const row of cells) {
    for (const cell of row) {
      const key = cellKey(cell.x, cell.y);

      if (cell.isEmpty || visited.has(key)) {
        continue;
      }

      const component = collectComponent(cells, cell.x, cell.y, cell.colorId, visited);

      if (
        component.length > threshold ||
        (preserveProtected &&
          component.some((point) => isProtectedEvidence(samples[point.y]?.[point.x])))
      ) {
        continue;
      }

      const boundaryCounts = countBoundaryColors(cells, component, cell.colorId);
      const boundaryTotal = [...boundaryCounts.values()].reduce((sum, count) => sum + count, 0);
      const dominant = [...boundaryCounts.entries()].sort((a, b) => b[1] - a[1])[0];

      if (!dominant || dominant[1] < 3 || dominant[1] / Math.max(1, boundaryTotal) < 0.7) {
        continue;
      }

      const replacement = paletteById.get(dominant[0]);

      if (!replacement) {
        continue;
      }

      for (const point of component) {
        replacements.set(cellKey(point.x, point.y), replacement);
      }
    }
  }

  return cells.map((row) =>
    row.map((cell) => {
      const replacement = replacements.get(cellKey(cell.x, cell.y));
      return replacement ? recolorCell(cell, replacement) : { ...cell };
    })
  );
}

function isProtectedEvidence(sample: GridSample | undefined): boolean {
  return Boolean(
    sample &&
      (sample.confidence >= 0.72 || sample.candidates.some((candidate) => candidate.protected))
  );
}

function adaptiveRareLimit(area: number): number {
  return Math.max(2, Math.min(5, Math.round(Math.sqrt(Math.max(1, area)) / 20)));
}

function adaptiveIslandLimit(area: number): number {
  return Math.max(1, Math.min(3, Math.round(Math.sqrt(Math.max(1, area)) / 32)));
}

function collectPointsByColor(cells: PatternCell[][]): Map<string, Point[]> {
  const points = new Map<string, Point[]>();

  for (const row of cells) {
    for (const cell of row) {
      if (cell.isEmpty) {
        continue;
      }

      const colorPoints = points.get(cell.colorId) ?? [];
      colorPoints.push({ x: cell.x, y: cell.y });
      points.set(cell.colorId, colorPoints);
    }
  }

  return points;
}

function collectComponent(
  cells: PatternCell[][],
  startX: number,
  startY: number,
  colorId: string,
  visited: Set<string>
): Point[] {
  const queue: Point[] = [{ x: startX, y: startY }];
  const component: Point[] = [];
  let queueIndex = 0;
  visited.add(cellKey(startX, startY));

  while (queueIndex < queue.length) {
    const current = queue[queueIndex];
    queueIndex += 1;

    if (!current) {
      continue;
    }

    component.push(current);

    for (const [x, y] of orthogonalNeighbors(current.x, current.y)) {
      const next = cells[y]?.[x];
      const key = cellKey(x, y);

      if (!next || next.isEmpty || next.colorId !== colorId || visited.has(key)) {
        continue;
      }

      visited.add(key);
      queue.push({ x, y });
    }
  }

  return component;
}

function countBoundaryColors(
  cells: PatternCell[][],
  component: Point[],
  colorId: string
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const point of component) {
    for (const [x, y] of orthogonalNeighbors(point.x, point.y)) {
      const neighbor = cells[y]?.[x];

      if (!neighbor || neighbor.isEmpty || neighbor.colorId === colorId) {
        continue;
      }

      counts.set(neighbor.colorId, (counts.get(neighbor.colorId) ?? 0) + 1);
    }
  }

  return counts;
}

function orthogonalNeighbors(x: number, y: number): Array<[number, number]> {
  return [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1]
  ];
}

function cloneCells(cells: PatternCell[][]): PatternCell[][] {
  return cells.map((row) => row.map((cell) => ({ ...cell })));
}

function recolorCell(cell: PatternCell, color: BeadColor): PatternCell {
  return { ...cell, colorId: color.id, code: color.code, hex: color.hex };
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}
