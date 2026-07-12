import type { BeadColor } from "../../types/bead";
import type { PatternCell } from "../../types/pattern";
import type { GridColorCandidate, GridSample } from "../../types/processing";
import { findNearestPerceptualColor } from "../color/lab";

type Point = { x: number; y: number };

const MIN_OUTLINE_COVERAGE = 0.18;
const MIN_COMPONENT_OUTLINE_RATIO = 0.75;

export function repairExteriorOutlineFragments(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[]
): PatternCell[][] {
  const repaired = cells.map((row) => row.map((cell) => ({ ...cell })));
  const visited = new Set<string>();
  const nearestCache = new Map<string, BeadColor>();
  const establishedOutlinePalette = findEstablishedOutlinePalette(cells, samples, palette);

  if (establishedOutlinePalette.length === 0) {
    return repaired;
  }

  for (const row of cells) {
    for (const cell of row) {
      const key = cellKey(cell.x, cell.y);

      if (cell.isEmpty || visited.has(key)) {
        continue;
      }

      const component = collectComponent(cells, cell, visited);
      const outlinePoints = component.flatMap((point) => {
        const sample = samples[point.y]?.[point.x];
        const outline = findOutlineEvidence(sample);
        return outline ? [{ ...point, outline }] : [];
      });

      if (
        !touchesEmptyCell(cells, component) ||
        outlinePoints.length / component.length < MIN_COMPONENT_OUTLINE_RATIO
      ) {
        continue;
      }

      for (const point of outlinePoints) {
        const current = repaired[point.y]?.[point.x];
        if (!current) continue;

        const replacement = findNearestPerceptualColor(
          point.outline.rgb,
          establishedOutlinePalette,
          nearestCache
        );

        if (current.colorId !== replacement.id) {
          repaired[point.y][point.x] = recolorCell(current, replacement);
        }
      }
    }
  }

  return repaired;
}

function findEstablishedOutlinePalette(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[]
): BeadColor[] {
  const establishedColorIds = new Set<string>();

  for (const row of cells) {
    for (const cell of row) {
      const sample = samples[cell.y]?.[cell.x];
      const leadingCandidate = sample?.candidates[0];

      if (
        !cell.isEmpty &&
        leadingCandidate?.kind === "outline" &&
        (leadingCandidate.protected || sample.edgeCoverage >= 0.4)
      ) {
        establishedColorIds.add(cell.colorId);
      }
    }
  }

  return palette.filter((color) => establishedColorIds.has(color.id));
}

function collectComponent(
  cells: PatternCell[][],
  start: PatternCell,
  visited: Set<string>
): Point[] {
  const queue: Point[] = [{ x: start.x, y: start.y }];
  const component: Point[] = [];
  visited.add(cellKey(start.x, start.y));

  for (let index = 0; index < queue.length; index += 1) {
    const point = queue[index];
    component.push(point);

    for (const [x, y] of orthogonalNeighbors(point.x, point.y)) {
      const neighbor = cells[y]?.[x];
      const key = cellKey(x, y);

      if (
        !neighbor ||
        neighbor.isEmpty ||
        neighbor.colorId !== start.colorId ||
        visited.has(key)
      ) {
        continue;
      }

      visited.add(key);
      queue.push({ x, y });
    }
  }

  return component;
}

function findOutlineEvidence(sample: GridSample | undefined): GridColorCandidate | null {
  if (
    !sample ||
    sample.edgeCoverage < MIN_OUTLINE_COVERAGE ||
    sample.candidates.some(
      (candidate) => candidate.kind === "color" && candidate.protected
    )
  ) {
    return null;
  }

  return sample.candidates.find((candidate) => candidate.kind === "outline") ?? null;
}

function touchesEmptyCell(cells: PatternCell[][], component: Point[]): boolean {
  return component.some((point) =>
    orthogonalNeighbors(point.x, point.y).some(
      ([x, y]) => cells[y]?.[x]?.isEmpty === true
    )
  );
}

function orthogonalNeighbors(x: number, y: number): Array<[number, number]> {
  return [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1]
  ];
}

function recolorCell(cell: PatternCell, color: BeadColor): PatternCell {
  return { ...cell, colorId: color.id, code: color.code, hex: color.hex };
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}
