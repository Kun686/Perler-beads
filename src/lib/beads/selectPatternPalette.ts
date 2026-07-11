import { deltaE76, findNearestPerceptualColor, rgbToLab } from "../color/lab";
import type { BeadColor } from "../../types/bead";
import type { GridColorCandidate, GridSample } from "../../types/processing";
import type { ImageMode } from "../../types/settings";

type WeightedPaletteColor = {
  color: BeadColor;
  weight: number;
  protected: boolean;
  exact: boolean;
  paletteIndex: number;
};

export function selectPatternPalette(
  samples: GridSample[][],
  maxColors: number,
  basePalette: BeadColor[],
  imageMode: ImageMode = "cartoon"
): BeadColor[] {
  if (basePalette.length === 0) {
    throw new Error("Palette cannot be empty.");
  }

  const hitMap = new Map<string, WeightedPaletteColor>();
  const nearestCache = new Map<string, BeadColor>();
  const paletteIndexes = new Map(basePalette.map((color, index) => [color.id, index]));

  for (const row of samples) {
    for (const sample of row) {
      if (sample.isEmpty || sample.candidates.length === 0) {
        continue;
      }

      const topScore = sample.candidates[0]?.score ?? 0;

      for (let index = 0; index < Math.min(3, sample.candidates.length); index += 1) {
        const candidate = sample.candidates[index];

        if (
          candidate.score < 0.045 ||
          (index > 0 && topScore > 0 && candidate.score / topScore < 0.35)
        ) {
          continue;
        }

        const color = findNearestPerceptualColor(candidate.rgb, basePalette, nearestCache);
        const candidateWeight =
          candidate.score * (index === 0 ? 1 : 0.35) * (candidate.protected ? 1.3 : 1);
        const exact = isExactBackgroundCandidate(candidate);
        const existing = hitMap.get(color.id);

        if (existing) {
          existing.weight += candidateWeight;
          existing.protected ||= candidate.protected;
          existing.exact ||= exact;
        } else {
          hitMap.set(color.id, {
            color,
            weight: candidateWeight,
            protected: candidate.protected,
            exact,
            paletteIndex: paletteIndexes.get(color.id) ?? basePalette.length
          });
        }
      }
    }
  }

  const clusters: WeightedPaletteColor[] = [];
  const hits = [...hitMap.values()].sort(compareWeightedColors);

  for (const hit of hits) {
    const cluster = clusters.find(
      (item) =>
        !(item.exact && hit.exact) &&
        areVisuallyEquivalent(item.color, hit.color, imageMode)
    );

    if (!cluster) {
      clusters.push({ ...hit });
      continue;
    }

    cluster.weight += hit.weight;
    cluster.protected ||= hit.protected;

    if (
      !cluster.exact &&
      shouldReplaceRepresentative(cluster.color, hit.color, hit.weight, cluster.weight)
    ) {
      cluster.color = hit.color;
    }
  }

  const totalClusterWeight = clusters.reduce((sum, cluster) => sum + cluster.weight, 0);
  const eligibleClusters = clusters.filter((cluster) => {
    if (imageMode === "photo" || cluster.protected || totalClusterWeight <= 0) {
      return true;
    }

    const lab = rgbToLab(cluster.color.rgb);
    const isNeutral = Math.hypot(lab.a, lab.b) <= 20;

    return !isNeutral || cluster.weight / totalClusterWeight >= 0.012;
  });
  const selected = (eligibleClusters.length > 0 ? eligibleClusters : clusters)
    .sort(compareWeightedColors)
    .slice(0, Math.max(1, Math.floor(maxColors)))
    .map((cluster) => cluster.color);

  return selected.length > 0 ? selected : [basePalette[0]];
}

export function isExactBackgroundCandidate(
  candidate: GridColorCandidate | undefined
): candidate is GridColorCandidate {
  return candidate?.kind === "background" && candidate.protected;
}

function compareWeightedColors(a: WeightedPaletteColor, b: WeightedPaletteColor): number {
  return (
    Number(b.exact) - Number(a.exact) ||
    Number(b.protected) - Number(a.protected) ||
    b.weight - a.weight ||
    a.paletteIndex - b.paletteIndex ||
    a.color.id.localeCompare(b.color.id)
  );
}

function areVisuallyEquivalent(a: BeadColor, b: BeadColor, imageMode: ImageMode): boolean {
  const aLab = rgbToLab(a.rgb);
  const bLab = rgbToLab(b.rgb);
  const distance = deltaE76(aLab, bLab);
  const aChroma = Math.hypot(aLab.a, aLab.b);
  const bChroma = Math.hypot(bLab.a, bLab.b);

  if (imageMode === "photo") {
    return distance <= 8;
  }

  if (aLab.l <= 32 && bLab.l <= 32) {
    return distance <= 18;
  }

  if (aChroma <= 18 && bChroma <= 18) {
    return distance <= 28;
  }

  if (aChroma >= 25 && bChroma >= 25) {
    return labHueDistance(aLab, bLab) <= 18 && distance <= 35;
  }

  return distance <= 12;
}

function labHueDistance(a: ReturnType<typeof rgbToLab>, b: ReturnType<typeof rgbToLab>): number {
  const aHue = (Math.atan2(a.b, a.a) * 180) / Math.PI;
  const bHue = (Math.atan2(b.b, b.a) * 180) / Math.PI;
  const distance = Math.abs(aHue - bHue);

  return Math.min(distance, 360 - distance);
}

function shouldReplaceRepresentative(
  current: BeadColor,
  next: BeadColor,
  nextWeight: number,
  combinedWeight: number
): boolean {
  const currentLab = rgbToLab(current.rgb);
  const nextLab = rgbToLab(next.rgb);

  if (currentLab.l <= 32 && nextLab.l <= 32) {
    return nextLab.l < currentLab.l;
  }

  return nextWeight > combinedWeight - nextWeight;
}
