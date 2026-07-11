import { deltaE76, rgbToLab, type LabColor } from "../color/lab";
import type { RgbColor } from "../../types/bead";
import type {
  BackgroundAnalysis,
  BackgroundCellFeature,
  GridSample
} from "../../types/processing";
import type {
  BackgroundMode,
  BackgroundTolerance
} from "../../types/settings";

const THRESHOLDS = {
  conservative: { strong: 5, weak: 10, local: 5 },
  balanced: { strong: 8, weak: 18, local: 8 },
  broad: { strong: 12, weak: 28, local: 12 }
} satisfies Record<
  BackgroundTolerance,
  {
    strong: number;
    weak: number;
    local: number;
  }
>;

const SIDE_TOP = 1;
const SIDE_RIGHT = 2;
const SIDE_BOTTOM = 4;
const SIDE_LEFT = 8;
const BORDER_LINK_THRESHOLD = THRESHOLDS.conservative.local;
const LOW_CONFIDENCE_THRESHOLD = 0.45;
const RECTANGULAR_GRID_ERROR = "Background feature grid must be rectangular.";

type BorderCoordinate = {
  x: number;
  y: number;
  sides: number;
};

type BorderCluster = {
  samples: number;
  sides: number;
  red: number;
  green: number;
  blue: number;
  lightness: number;
  a: number;
  b: number;
};

type BorderModel = {
  cluster: BorderCluster;
  support: Set<number>;
};

export function analyzeBackground(
  cells: BackgroundCellFeature[][],
  tolerance: BackgroundTolerance
): BackgroundAnalysis {
  validateRectangularGrid(cells);

  const height = cells.length;
  const width = cells[0]?.length ?? 0;
  const mask = cells.map((row) => row.map(() => false));

  if (height === 0 || width === 0) {
    return {
      mask,
      detectedColor: { r: 0, g: 0, b: 0 },
      confidence: 0,
      backgroundCells: 0,
      foregroundCells: 0
    };
  }

  const labs = cells.map((row) => row.map((cell) => rgbToLab(cell.rgb)));
  const border = gatherBorderCoordinates(width, height);
  const borderModel = findDominantBorderCluster(cells, labs, border);
  const dominant = borderModel.cluster;
  const detectedColor = clusterRgb(dominant);
  const backgroundLab = clusterLab(dominant);
  const confidence = borderConfidence(dominant, border.length);
  const effectiveTolerance =
    confidence < LOW_CONFIDENCE_THRESHOLD ? "conservative" : tolerance;
  const thresholds = THRESHOLDS[effectiveTolerance];
  const globalDistances = labs.map((row) =>
    row.map((lab) => deltaE76(lab, backgroundLab))
  );
  const queue: Array<{ x: number; y: number }> = [];

  for (const coordinate of border) {
    const cell = cells[coordinate.y][coordinate.x];

    if (
      isStrongBackground(
        cell,
        globalDistances[coordinate.y][coordinate.x],
        thresholds.strong
      )
    ) {
      addToMask(mask, queue, coordinate.x, coordinate.y);
    }
  }

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const current = queue[queueIndex];
    const neighbors = orthogonalNeighbors(current.x, current.y, width, height);

    for (const neighbor of neighbors) {
      if (mask[neighbor.y][neighbor.x]) {
        continue;
      }

      const cell = cells[neighbor.y][neighbor.x];

      if (
        isBorderCell(neighbor.x, neighbor.y, width, height) &&
        !borderModel.support.has(neighbor.y * width + neighbor.x) &&
        cell.transparentCoverage < 0.5
      ) {
        continue;
      }

      const localDistance = deltaE76(
        labs[current.y][current.x],
        labs[neighbor.y][neighbor.x]
      );

      if (
        isWeakBackground(
          cell,
          globalDistances[neighbor.y][neighbor.x],
          localDistance,
          thresholds.weak,
          thresholds.local
        )
      ) {
        addToMask(mask, queue, neighbor.x, neighbor.y);
      }
    }
  }

  fillOneCellHoles(cells, mask, width, height);

  let backgroundCells = 0;

  for (const row of mask) {
    for (const isBackground of row) {
      if (isBackground) {
        backgroundCells += 1;
      }
    }
  }

  const totalCells = width * height;

  return {
    mask,
    detectedColor,
    confidence,
    backgroundCells,
    foregroundCells: totalCells - backgroundCells
  };
}

function validateRectangularGrid(cells: BackgroundCellFeature[][]): void {
  if (cells.length === 0) {
    return;
  }

  const width = cells[0].length;

  for (const row of cells) {
    if (row.length !== width) {
      throw new Error(RECTANGULAR_GRID_ERROR);
    }
  }
}

export function applyBackgroundMode(
  samples: GridSample[][],
  analysis: BackgroundAnalysis,
  mode: BackgroundMode,
  fillColor: RgbColor
): GridSample[][] {
  return samples.map((row, y) =>
    row.map((sample, x) => {
      const cloned = cloneSample(sample);

      if (!analysis.mask[y]?.[x]) {
        return cloned;
      }

      if (mode === "preserve") {
        return { ...cloned, backgroundCoverage: 1 };
      }

      if (mode === "empty") {
        return emptyBackgroundSample();
      }

      return filledBackgroundSample(
        mode === "white-beads" ? { r: 255, g: 255, b: 255 } : fillColor
      );
    })
  );
}

export function isCanonicalFilledBackgroundSample(sample: GridSample): boolean {
  const candidate = sample.candidates[0];

  return (
    !sample.isEmpty &&
    sample.candidates.length === 1 &&
    sample.confidence === 1 &&
    sample.edgeCoverage === 0 &&
    sample.backgroundCoverage === 1 &&
    candidate?.kind === "background" &&
    candidate.protected === true &&
    candidate.coverage === 1 &&
    candidate.score === 1
  );
}

function cloneSample(sample: GridSample): GridSample {
  return {
    ...sample,
    candidates: sample.candidates.map((candidate) => ({
      ...candidate,
      rgb: { ...candidate.rgb }
    }))
  };
}

function emptyBackgroundSample(): GridSample {
  return {
    candidates: [],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 1,
    isEmpty: true
  };
}

function filledBackgroundSample(rgb: RgbColor): GridSample {
  return {
    candidates: [
      {
        kind: "background",
        rgb: { ...rgb },
        coverage: 1,
        score: 1,
        protected: true
      }
    ],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 1,
    isEmpty: false
  };
}

function gatherBorderCoordinates(width: number, height: number): BorderCoordinate[] {
  const border: BorderCoordinate[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sides = 0;

      if (y === 0) sides |= SIDE_TOP;
      if (x === width - 1) sides |= SIDE_RIGHT;
      if (y === height - 1) sides |= SIDE_BOTTOM;
      if (x === 0) sides |= SIDE_LEFT;

      if (sides !== 0) {
        border.push({ x, y, sides });
      }
    }
  }

  return border;
}

function findDominantBorderCluster(
  cells: BackgroundCellFeature[][],
  labs: LabColor[][],
  border: BorderCoordinate[]
): BorderModel {
  const components: BorderModel[] = [];
  const borderIndexes = new Map<number, number>();
  const labBinIndexes = new Map<string, number[]>();
  const visited = Array.from({ length: border.length }, () => false);
  const width = cells[0].length;

  for (let index = 0; index < border.length; index += 1) {
    const coordinate = border[index];
    borderIndexes.set(coordinate.y * width + coordinate.x, index);
    const binKey = labBinKey(labs[coordinate.y][coordinate.x]);
    const matchingIndexes = labBinIndexes.get(binKey);

    if (matchingIndexes) {
      matchingIndexes.push(index);
    } else {
      labBinIndexes.set(binKey, [index]);
    }
  }

  for (let startIndex = 0; startIndex < border.length; startIndex += 1) {
    if (visited[startIndex]) {
      continue;
    }

    const cluster: BorderCluster = {
      samples: 0,
      sides: 0,
      red: 0,
      green: 0,
      blue: 0,
      lightness: 0,
      a: 0,
      b: 0
    };
    const support = new Set<number>();
    const queue = [startIndex];

    visited[startIndex] = true;

    for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
      const index = queue[queueIndex];
      const coordinate = border[index];
      const rgb = cells[coordinate.y][coordinate.x].rgb;
      const lab = labs[coordinate.y][coordinate.x];
      const coordinateKey = coordinate.y * width + coordinate.x;

      cluster.samples += 1;
      cluster.sides |= coordinate.sides;
      cluster.red += rgb.r;
      cluster.green += rgb.g;
      cluster.blue += rgb.b;
      cluster.lightness += lab.l;
      cluster.a += lab.a;
      cluster.b += lab.b;
      support.add(coordinateKey);

      const binKey = labBinKey(lab);
      const matchingIndexes = labBinIndexes.get(binKey);

      if (matchingIndexes) {
        labBinIndexes.delete(binKey);

        for (const matchingIndex of matchingIndexes) {
          if (!visited[matchingIndex]) {
            visited[matchingIndex] = true;
            queue.push(matchingIndex);
          }
        }
      }

      for (const neighbor of orthogonalNeighbors(
        coordinate.x,
        coordinate.y,
        width,
        cells.length
      )) {
        const neighborIndex = borderIndexes.get(neighbor.y * width + neighbor.x);

        if (neighborIndex === undefined || visited[neighborIndex]) {
          continue;
        }

        if (deltaE76(lab, labs[neighbor.y][neighbor.x]) > BORDER_LINK_THRESHOLD) {
          continue;
        }

        visited[neighborIndex] = true;
        queue.push(neighborIndex);
      }
    }

    components.push({ cluster, support });
  }

  let dominant = components[0];

  for (const component of components.slice(1)) {
    if (isWiderCluster(component.cluster, dominant.cluster)) {
      dominant = component;
    }
  }

  return dominant;
}

function labBinKey(lab: LabColor): string {
  return `${Math.round(lab.l / 8)},${Math.round(lab.a / 10)},${Math.round(
    lab.b / 10
  )}`;
}

function isWiderCluster(candidate: BorderCluster, current: BorderCluster): boolean {
  const candidateSides = countSides(candidate.sides);
  const currentSides = countSides(current.sides);

  if (candidateSides !== currentSides) {
    return candidateSides > currentSides;
  }

  return candidate.samples > current.samples;
}

function borderConfidence(cluster: BorderCluster, borderCells: number): number {
  const support = cluster.samples + countSides(cluster.sides);
  return Math.min(1, Math.max(0, support / (borderCells + 4)));
}

function clusterRgb(cluster: BorderCluster): RgbColor {
  return {
    r: Math.round(cluster.red / cluster.samples),
    g: Math.round(cluster.green / cluster.samples),
    b: Math.round(cluster.blue / cluster.samples)
  };
}

function clusterLab(cluster: BorderCluster): LabColor {
  return {
    l: cluster.lightness / cluster.samples,
    a: cluster.a / cluster.samples,
    b: cluster.b / cluster.samples
  };
}

function isStrongBackground(
  cell: BackgroundCellFeature,
  globalDistance: number,
  strongThreshold: number
): boolean {
  if (cell.transparentCoverage >= 0.5) {
    return true;
  }

  return !hasProtectedEvidence(cell) && globalDistance <= strongThreshold;
}

function isWeakBackground(
  cell: BackgroundCellFeature,
  globalDistance: number,
  localDistance: number,
  weakThreshold: number,
  localThreshold: number
): boolean {
  if (cell.transparentCoverage >= 0.5) {
    return true;
  }

  return (
    !hasProtectedEvidence(cell) &&
    (globalDistance <= weakThreshold || localDistance <= localThreshold)
  );
}

function hasProtectedEvidence(cell: BackgroundCellFeature): boolean {
  return cell.outlineCoverage >= 0.25 || cell.saturatedCoverage >= 0.35;
}

function addToMask(
  mask: boolean[][],
  queue: Array<{ x: number; y: number }>,
  x: number,
  y: number
): void {
  if (!mask[y][x]) {
    mask[y][x] = true;
    queue.push({ x, y });
  }
}

function orthogonalNeighbors(
  x: number,
  y: number,
  width: number,
  height: number
): Array<{ x: number; y: number }> {
  const neighbors: Array<{ x: number; y: number }> = [];

  if (y > 0) neighbors.push({ x, y: y - 1 });
  if (x + 1 < width) neighbors.push({ x: x + 1, y });
  if (y + 1 < height) neighbors.push({ x, y: y + 1 });
  if (x > 0) neighbors.push({ x: x - 1, y });

  return neighbors;
}

function isBorderCell(
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  return x === 0 || y === 0 || x === width - 1 || y === height - 1;
}

function fillOneCellHoles(
  cells: BackgroundCellFeature[][],
  mask: boolean[][],
  width: number,
  height: number
): void {
  const holes: Array<{ x: number; y: number }> = [];

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (mask[y][x] || cells[y][x].outlineCoverage > 0) {
        continue;
      }

      const maskedNeighbors = orthogonalNeighbors(x, y, width, height).filter(
        (neighbor) => mask[neighbor.y][neighbor.x]
      ).length;

      if (maskedNeighbors >= 3) {
        holes.push({ x, y });
      }
    }
  }

  for (const hole of holes) {
    mask[hole.y][hole.x] = true;
  }
}

function countSides(sides: number): number {
  let count = 0;

  for (let remaining = sides; remaining > 0; remaining >>= 1) {
    count += remaining & 1;
  }

  return count;
}
