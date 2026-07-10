import type { BeadColor, RgbColor } from "../../types/bead";
export { findNearestPerceptualColor } from "../color/lab";

export function colorDistance(a: RgbColor, b: RgbColor): number {
  const red = a.r - b.r;
  const green = a.g - b.g;
  const blue = a.b - b.b;

  return red * red + green * green + blue * blue;
}

export function rgbCacheKey(rgb: RgbColor): string {
  return `${rgb.r},${rgb.g},${rgb.b}`;
}

export function findNearestColor(
  rgb: RgbColor,
  palette: BeadColor[],
  cache = new Map<string, BeadColor>()
): BeadColor {
  const key = rgbCacheKey(rgb);
  const cached = cache.get(key);

  if (cached) {
    return cached;
  }

  if (palette.length === 0) {
    throw new Error("Palette cannot be empty.");
  }

  let nearest = palette[0];
  let nearestDistance = colorDistance(rgb, nearest.rgb);

  for (let index = 1; index < palette.length; index += 1) {
    const candidate = palette[index];
    const distance = colorDistance(rgb, candidate.rgb);

    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }

  cache.set(key, nearest);
  return nearest;
}
