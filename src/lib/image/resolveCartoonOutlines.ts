import type { GridColorCandidate, GridSample } from "../../types/processing";

const STRONG_OUTLINE_COVERAGE = 0.4;
const WEAK_OUTLINE_COVERAGE = 0.12;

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

  const isConnected =
    sample.edgeCoverage >= WEAK_OUTLINE_COVERAGE &&
    bridgesStrongOutline(samples, x, y);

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
    candidates: [
      ...nonOutline,
      {
        ...outline,
        score: Math.min(outline.score, (nonOutline[0]?.score ?? 0) * 0.25),
        protected: false
      }
    ]
  };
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
