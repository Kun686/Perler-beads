import type { BeadColor } from "../../types/bead";
import type { PatternCell } from "../../types/pattern";
import type { GridSample } from "../../types/processing";
import { deltaE76, findNearestPerceptualColor, rgbToLab } from "../color/lab";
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

  const islandMerged = mergeUnprotectedIslands(
    rareMerged,
    samples,
    palette,
    islandLimit,
    options.isolatedCleanupCount <= 0
  );

  return pruneWeakOutlineLeaves(islandMerged, samples, palette);
}

function pruneWeakOutlineLeaves(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[]
): PatternCell[][] {
  const area = cells.length * (cells[0]?.length ?? 0);
  const maxComponentSize = Math.max(6, Math.min(30, Math.round(Math.sqrt(area) / 2)));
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
      const bounds = componentBounds(component);
      const hasBranchPoint = component.some(
        (point) => countSameColorNeighbors(cells, point.x, point.y, cell.colorId) >= 3
      );
      const isCompactOutline =
        component.length >= 4 &&
        component.length <= maxComponentSize &&
        bounds.width >= 2 &&
        bounds.height >= 2 &&
        bounds.width <= 6 &&
        bounds.height <= 9 &&
        component.every((point) =>
          samples[point.y]?.[point.x]?.candidates.some((candidate) => candidate.kind === "outline")
        );

      if (!isCompactOutline || !hasBranchPoint) {
        continue;
      }

      for (const point of component) {
        const sample = samples[point.y]?.[point.x];

        if (
          !sample ||
          sample.edgeCoverage >= 0.5 ||
          countSameColorNeighbors(cells, point.x, point.y, cell.colorId) !== 1
        ) {
          continue;
        }

        const boundary = dominantBoundaryColorAt(cells, point.x, point.y, cell.colorId);
        const replacement = boundary ? paletteById.get(boundary) : undefined;

        if (replacement) {
          replacements.set(cellKey(point.x, point.y), replacement);
        }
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

function mergeUnprotectedRareColors(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[],
  threshold: number,
  preserveProtected: boolean
): PatternCell[][] {
  const counts = countColors(cells);
  const commonColors = palette.filter((color) => {
    const count = counts[color.id] ?? 0;
    return preserveProtected ? count > threshold : count >= threshold;
  });

  if (commonColors.length === 0) {
    return cloneCells(cells);
  }

  const pointsByColor = collectPointsByColor(cells);
  const replacements = new Map<string, BeadColor>();
  const pointReplacements = new Map<string, BeadColor>();
  const paletteById = new Map(palette.map((color) => [color.id, color]));

  for (const color of palette) {
    const count = counts[color.id] ?? 0;
    const points = pointsByColor.get(color.id) ?? [];
    const isRare = preserveProtected ? count <= threshold : count < threshold;

    if (count <= 0 || !isRare) {
      continue;
    }

    const replacement = findNearestPerceptualColor(color.rgb, commonColors);
    const distance = deltaE76(rgbToLab(color.rgb), rgbToLab(replacement.rgb));
    const hasProtectedEvidence = points.some((point) =>
      isProtectedEvidence(samples[point.y]?.[point.x])
    );
    const hasProtectedColorEvidence = points.some((point) =>
      hasProtectedColorCandidate(samples[point.y]?.[point.x])
    );
    const isFragmentedNoise = isFragmentedRareColor(cells, color.id, points);

    if (isFragmentedNoise && !hasProtectedColorEvidence) {
      for (const point of points) {
        const boundaryColorId = dominantBoundaryColorAt(cells, point.x, point.y, color.id);
        const localReplacement = boundaryColorId
          ? paletteById.get(boundaryColorId)
          : undefined;
        pointReplacements.set(
          cellKey(point.x, point.y),
          localReplacement ?? replacement
        );
      }
      continue;
    }

    if (preserveProtected && hasProtectedEvidence && distance > 45) {
      continue;
    }

    replacements.set(color.id, replacement);
  }

  return cells.map((row) =>
    row.map((cell) => {
      const pointReplacement = pointReplacements.get(cellKey(cell.x, cell.y));
      if (pointReplacement) {
        return recolorCell(cell, pointReplacement);
      }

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

function hasProtectedColorCandidate(sample: GridSample | undefined): boolean {
  return Boolean(
    sample?.candidates.some(
      (candidate) => candidate.kind === "color" && candidate.protected
    )
  );
}

function adaptiveRareLimit(area: number): number {
  return Math.max(2, Math.min(16, Math.ceil(Math.max(1, area) * 0.001) + 1));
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

function isFragmentedRareColor(
  cells: PatternCell[][],
  colorId: string,
  points: Point[]
): boolean {
  if (points.length < 3) {
    return false;
  }

  const visited = new Set<string>();
  const componentSizes: number[] = [];

  for (const point of points) {
    if (visited.has(cellKey(point.x, point.y))) {
      continue;
    }

    componentSizes.push(collectComponent(cells, point.x, point.y, colorId, visited).length);
  }

  const largestComponent = Math.max(...componentSizes);
  const maxNoiseComponent = Math.max(1, Math.ceil(points.length * 0.25));

  return componentSizes.length >= 3 && largestComponent <= maxNoiseComponent;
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

function countSameColorNeighbors(
  cells: PatternCell[][],
  x: number,
  y: number,
  colorId: string
): number {
  return orthogonalNeighbors(x, y).filter(
    ([neighborX, neighborY]) => cells[neighborY]?.[neighborX]?.colorId === colorId
  ).length;
}

function dominantBoundaryColorAt(
  cells: PatternCell[][],
  x: number,
  y: number,
  colorId: string
): string | null {
  const counts = new Map<string, number>();

  for (const [neighborX, neighborY] of orthogonalNeighbors(x, y)) {
    const neighbor = cells[neighborY]?.[neighborX];

    if (!neighbor || neighbor.isEmpty || neighbor.colorId === colorId) {
      continue;
    }

    counts.set(neighbor.colorId, (counts.get(neighbor.colorId) ?? 0) + 1);
  }

  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function componentBounds(component: Point[]): { width: number; height: number } {
  const xs = component.map((point) => point.x);
  const ys = component.map((point) => point.y);

  return {
    width: Math.max(...xs) - Math.min(...xs) + 1,
    height: Math.max(...ys) - Math.min(...ys) + 1
  };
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
