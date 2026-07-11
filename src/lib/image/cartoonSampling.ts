import { rgbToLab, type LabColor } from "../color/lab";
import type { RgbColor } from "../../types/bead";
import type {
  GridColorCandidate,
  GridSample,
  RgbaSample
} from "../../types/processing";

type ColorCluster = {
  red: number;
  green: number;
  blue: number;
  weight: number;
  chroma: number;
  neutral: boolean;
};

const OUTLINE_RGB: RgbColor = { r: 0, g: 0, b: 0 };
const MIN_OPAQUE_COVERAGE = 0.001;

export function sampleCartoonCell(samples: RgbaSample[]): GridSample {
  const clusters = new Map<string, ColorCluster>();
  let totalWeight = 0;
  let opaqueWeight = 0;
  let outlineWeight = 0;

  for (const sample of samples) {
    const sourceWeight = Math.max(0, sample.weight ?? 1);
    const alpha = Math.max(0, Math.min(255, sample.a ?? 255)) / 255;
    const weight = sourceWeight * alpha;
    totalWeight += sourceWeight;
    opaqueWeight += weight;

    if (weight <= 0) {
      continue;
    }

    const rgb = { r: sample.r, g: sample.g, b: sample.b };
    const lab = rgbToLab(rgb);
    const chroma = Math.hypot(lab.a, lab.b);

    if (isOutline(lab, chroma)) {
      outlineWeight += weight;
      continue;
    }

    const key = labClusterKey(lab);
    const cluster = clusters.get(key) ?? {
      red: 0,
      green: 0,
      blue: 0,
      weight: 0,
      chroma: 0,
      neutral: isNeutralWhite(lab, chroma)
    };

    cluster.red += rgb.r * weight;
    cluster.green += rgb.g * weight;
    cluster.blue += rgb.b * weight;
    cluster.weight += weight;
    cluster.chroma += chroma * weight;
    cluster.neutral &&= isNeutralWhite(lab, chroma);
    clusters.set(key, cluster);
  }

  const opaqueCoverage = coverage(opaqueWeight, totalWeight);

  if (opaqueCoverage <= MIN_OPAQUE_COVERAGE) {
    return emptySample();
  }

  const edgeCoverage = coverage(outlineWeight, totalWeight);
  const candidates: GridColorCandidate[] = [];

  if (outlineWeight > 0) {
    candidates.push({
      kind: "outline",
      rgb: OUTLINE_RGB,
      coverage: edgeCoverage,
      score: edgeCoverage >= 0.18 ? edgeCoverage * 2.2 : edgeCoverage * 0.8,
      protected: edgeCoverage >= 0.2
    });
  }

  for (const cluster of clusters.values()) {
    const clusterCoverage = coverage(cluster.weight, totalWeight);
    const averageChroma = cluster.chroma / cluster.weight;
    const emphasis = cluster.neutral
      ? 0.18
      : 1.15 + Math.min(0.85, averageChroma / 100);

    candidates.push({
      kind: "color",
      rgb: {
        r: clampChannel(cluster.red / cluster.weight),
        g: clampChannel(cluster.green / cluster.weight),
        b: clampChannel(cluster.blue / cluster.weight)
      },
      coverage: clusterCoverage,
      score: clusterCoverage * emphasis,
      protected: clusterCoverage >= 0.12 && averageChroma >= 45
    });
  }

  sortCandidates(candidates);

  return {
    candidates,
    confidence: candidateConfidence(candidates),
    edgeCoverage,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

export function samplePhotoCell(samples: RgbaSample[]): GridSample {
  let totalWeight = 0;
  let opaqueWeight = 0;
  let red = 0;
  let green = 0;
  let blue = 0;

  for (const sample of samples) {
    const sourceWeight = Math.max(0, sample.weight ?? 1);
    const alpha = Math.max(0, Math.min(255, sample.a ?? 255)) / 255;
    const weight = sourceWeight * alpha;
    totalWeight += sourceWeight;
    opaqueWeight += weight;
    red += sample.r * weight;
    green += sample.g * weight;
    blue += sample.b * weight;
  }

  const opaqueCoverage = coverage(opaqueWeight, totalWeight);

  if (opaqueCoverage <= MIN_OPAQUE_COVERAGE) {
    return emptySample();
  }

  return {
    candidates: [
      {
        kind: "color",
        rgb: {
          r: clampChannel(red / opaqueWeight),
          g: clampChannel(green / opaqueWeight),
          b: clampChannel(blue / opaqueWeight)
        },
        coverage: opaqueCoverage,
        score: opaqueCoverage,
        protected: false
      }
    ],
    confidence: opaqueCoverage,
    edgeCoverage: 0,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

function emptySample(): GridSample {
  return {
    candidates: [],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 0,
    isEmpty: true
  };
}

function sortCandidates(candidates: GridColorCandidate[]): void {
  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.protected) - Number(a.protected) ||
      b.coverage - a.coverage
  );
}

function candidateConfidence(candidates: GridColorCandidate[]): number {
  const topScore = candidates[0]?.score ?? 0;
  const secondScore = candidates[1]?.score ?? 0;

  return topScore <= 0
    ? 0
    : Math.min(1, (topScore - secondScore) / topScore + 0.35);
}

function isOutline(lab: LabColor, chroma: number): boolean {
  return lab.l <= 28 || (lab.l <= 53 && chroma <= 20);
}

function isNeutralWhite(lab: LabColor, chroma: number): boolean {
  return lab.l >= 88 && chroma <= 18;
}

function labClusterKey(lab: LabColor): string {
  return `${Math.round(lab.l / 16)},${Math.round(lab.a / 20)},${Math.round(lab.b / 20)}`;
}

function coverage(weight: number, totalWeight: number): number {
  return totalWeight <= 0 ? 0 : weight / totalWeight;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}
