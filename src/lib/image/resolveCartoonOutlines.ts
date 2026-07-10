import type { GridColorCandidate, GridSample } from "../../types/processing";

const STRONG_OUTLINE_COVERAGE = 0.34;
const WEAK_OUTLINE_COVERAGE = 0.12;
const CONNECTED_OUTLINE_COVERAGE = 0.26;

export function resolveCartoonOutlineCandidates(samples: GridSample[][]): GridSample[][] {
  return samples.map((row, y) =>
    row.map((sample, x) => resolveSample(samples, sample, x, y))
  );
}

function resolveSample(
  samples: GridSample[][],
  sample: GridSample,
  x: number,
  y: number
): GridSample {
  if (sample.isEmpty) {
    return sample;
  }

  const outline = sample.candidates.find((candidate) => candidate.kind === "outline");

  if (!outline) {
    return sample;
  }

  if (sample.edgeCoverage >= STRONG_OUTLINE_COVERAGE) {
    return promoteOutline(sample, outline, true);
  }

  const strongNeighbors = countStrongNeighbors(samples, x, y);
  const isConnected =
    sample.edgeCoverage >= WEAK_OUTLINE_COVERAGE &&
    (bridgesStrongOutline(samples, x, y) ||
      strongNeighbors >= 2 ||
      (sample.edgeCoverage >= CONNECTED_OUTLINE_COVERAGE && strongNeighbors >= 1));

  return isConnected
    ? promoteOutline(sample, outline, true)
    : demoteOutline(sample, outline);
}

function promoteOutline(
  sample: GridSample,
  outline: GridColorCandidate,
  protectedOutline: boolean
): GridSample {
  return {
    ...sample,
    candidates: [
      { ...outline, protected: outline.protected || protectedOutline },
      ...sample.candidates.filter((candidate) => candidate !== outline)
    ]
  };
}

function demoteOutline(sample: GridSample, outline: GridColorCandidate): GridSample {
  const nonOutline = sample.candidates.filter((candidate) => candidate !== outline);

  if (nonOutline.length === 0) {
    return sample;
  }

  return {
    ...sample,
    candidates: [...nonOutline, { ...outline, protected: false }]
  };
}

function countStrongNeighbors(samples: GridSample[][], x: number, y: number): number {
  let count = 0;

  for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
      if (offsetX === 0 && offsetY === 0) {
        continue;
      }

      if ((samples[y + offsetY]?.[x + offsetX]?.edgeCoverage ?? 0) >= STRONG_OUTLINE_COVERAGE) {
        count += 1;
      }
    }
  }

  return count;
}

function bridgesStrongOutline(samples: GridSample[][], x: number, y: number): boolean {
  return [
    [[-1, 0], [1, 0]],
    [[0, -1], [0, 1]],
    [[-1, -1], [1, 1]],
    [[1, -1], [-1, 1]]
  ].some(([first, second]) =>
    isStrong(samples, x + first[0], y + first[1]) &&
    isStrong(samples, x + second[0], y + second[1])
  );
}

function isStrong(samples: GridSample[][], x: number, y: number): boolean {
  return (samples[y]?.[x]?.edgeCoverage ?? 0) >= STRONG_OUTLINE_COVERAGE;
}
