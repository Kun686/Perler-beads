import { deltaE76, rgbToLab, type LabColor } from "../color/lab";
import type { RgbColor } from "../../types/bead";
import type {
  CartoonSamplingOptions,
  GridColorCandidate,
  GridSample,
  RgbaSample
} from "../../types/processing";
import type { BackgroundMode } from "../../types/settings";

type ColorCluster = {
  red: number;
  green: number;
  blue: number;
  weight: number;
  chroma: number;
};

const OUTLINE_RGB: RgbColor = { r: 0, g: 0, b: 0 };

export function sampleCartoonCell(
  samples: RgbaSample[],
  options: CartoonSamplingOptions
): GridSample {
  const clusters = new Map<string, ColorCluster>();
  let totalWeight = 0;
  let outlineWeight = 0;
  let backgroundWeight = 0;
  const detectedBackgroundLab = rgbToLab(options.detectedBackgroundColor);
  const normalizedBackgroundColor = normalizeDetectedBackground(
    options.detectedBackgroundColor,
    detectedBackgroundLab
  );

  for (const sample of samples) {
    const alpha = (sample.a ?? 255) / 255;
    const weight = Math.max(0, sample.weight ?? 1) * alpha;

    if (weight <= 0.001) {
      backgroundWeight += sample.weight ?? 1;
      totalWeight += sample.weight ?? 1;
      continue;
    }

    const rgb = { r: sample.r, g: sample.g, b: sample.b };
    const lab = rgbToLab(rgb);
    const chroma = Math.hypot(lab.a, lab.b);

    totalWeight += weight;

    if (isDetectedBackground(lab, detectedBackgroundLab)) {
      backgroundWeight += weight;
      continue;
    }

    if (isOutline(lab, chroma)) {
      outlineWeight += weight;
      continue;
    }

    if (isNeutralBackground(lab, chroma)) {
      backgroundWeight += weight;
      continue;
    }

    const key = labClusterKey(lab);
    const cluster = clusters.get(key) ?? {
      red: 0,
      green: 0,
      blue: 0,
      weight: 0,
      chroma: 0
    };

    cluster.red += rgb.r * weight;
    cluster.green += rgb.g * weight;
    cluster.blue += rgb.b * weight;
    cluster.weight += weight;
    cluster.chroma += chroma * weight;
    clusters.set(key, cluster);
  }

  if (totalWeight <= 0) {
    return backgroundSample(normalizedBackgroundColor, options.removeBackground);
  }

  const edgeCoverage = outlineWeight / totalWeight;
  const backgroundCoverage = backgroundWeight / totalWeight;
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
    const coverage = cluster.weight / totalWeight;
    const averageChroma = cluster.chroma / cluster.weight;

    candidates.push({
      kind: "color",
      rgb: {
        r: clampChannel(cluster.red / cluster.weight),
        g: clampChannel(cluster.green / cluster.weight),
        b: clampChannel(cluster.blue / cluster.weight)
      },
      coverage,
      score: coverage * (1.15 + Math.min(0.85, averageChroma / 100)),
      protected: coverage >= 0.12 && averageChroma >= 45
    });
  }

  candidates.push({
    kind: "background",
    rgb: normalizedBackgroundColor,
    coverage: backgroundCoverage,
    score: backgroundCoverage * (clusters.size === 0 && edgeCoverage < 0.1 ? 1 : 0.18),
    protected: backgroundCoverage >= 0.92
  });

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.protected) - Number(a.protected) ||
      b.coverage - a.coverage
  );

  const isEmpty = options.removeBackground && backgroundCoverage >= 0.72;
  const topScore = candidates[0]?.score ?? 0;
  const secondScore = candidates[1]?.score ?? 0;
  const confidence = topScore <= 0 ? 0 : Math.min(1, (topScore - secondScore) / topScore + 0.35);

  if (isEmpty) {
    const backgroundIndex = candidates.findIndex((candidate) => candidate.kind === "background");

    if (backgroundIndex > 0) {
      const [background] = candidates.splice(backgroundIndex, 1);
      candidates.unshift(background);
    }
  }

  return {
    candidates,
    confidence,
    edgeCoverage,
    backgroundCoverage,
    isEmpty
  };
}

export function markConnectedBackgroundEmpty(samples: GridSample[][]): GridSample[][] {
  return applyConnectedBackgroundMode(samples, "empty", { r: 255, g: 255, b: 255 });
}

export function applyConnectedBackgroundMode(
  samples: GridSample[][],
  mode: BackgroundMode,
  backgroundColor: RgbColor
): GridSample[][] {
  const connected = findConnectedBackgroundKeys(samples);

  return samples.map((row, y) =>
    row.map((sample, x) => {
      const isConnected = connected.has(`${x},${y}`);

      if (!isConnected) {
        return { ...sample, isEmpty: false };
      }

      if (mode === "empty") {
        return { ...sample, isEmpty: true };
      }

      return {
        ...sample,
        isEmpty: false,
        candidates: sample.candidates.map((candidate) =>
          candidate.kind === "background" ? { ...candidate, rgb: backgroundColor } : candidate
        )
      };
    })
  );
}

function findConnectedBackgroundKeys(samples: GridSample[][]): Set<string> {
  const height = samples.length;
  const width = samples[0]?.length ?? 0;
  const connected = new Set<string>();
  const queue: Array<{ x: number; y: number }> = [];
  let queueIndex = 0;

  for (let x = 0; x < width; x += 1) {
    queue.push({ x, y: 0 }, { x, y: height - 1 });
  }
  for (let y = 1; y < height - 1; y += 1) {
    queue.push({ x: 0, y }, { x: width - 1, y });
  }

  while (queueIndex < queue.length) {
    const current = queue[queueIndex];
    queueIndex += 1;

    if (!current || current.x < 0 || current.x >= width || current.y < 0 || current.y >= height) {
      continue;
    }

    const key = `${current.x},${current.y}`;
    const sample = samples[current.y]?.[current.x];

    if (connected.has(key) || !sample || !isBackgroundCandidate(sample)) {
      continue;
    }

    connected.add(key);
    queue.push(
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 }
    );
  }

  return connected;
}

function backgroundSample(backgroundColor: RgbColor, isEmpty: boolean): GridSample {
  return {
    candidates: [
      {
        kind: "background",
        rgb: backgroundColor,
        coverage: 1,
        score: 1,
        protected: true
      }
    ],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 1,
    isEmpty
  };
}

function isBackgroundCandidate(sample: GridSample): boolean {
  return sample.backgroundCoverage >= 0.72 && sample.candidates[0]?.kind === "background";
}

function isDetectedBackground(lab: LabColor, detectedBackgroundLab: LabColor): boolean {
  return deltaE76(lab, detectedBackgroundLab) <= 4.5;
}

function normalizeDetectedBackground(rgb: RgbColor, lab: LabColor): RgbColor {
  return lab.l >= 92 && Math.hypot(lab.a, lab.b) <= 10
    ? { r: 255, g: 255, b: 255 }
    : rgb;
}

function isOutline(lab: LabColor, chroma: number): boolean {
  return lab.l <= 28 || (lab.l <= 53 && chroma <= 20);
}

function isNeutralBackground(lab: LabColor, chroma: number): boolean {
  return lab.l >= 88 && chroma <= 18;
}

function labClusterKey(lab: LabColor): string {
  return `${Math.round(lab.l / 16)},${Math.round(lab.a / 20)},${Math.round(lab.b / 20)}`;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}
