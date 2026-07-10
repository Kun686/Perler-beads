import type { BeadColor, RgbColor } from "../../types/bead";

export type LabColor = {
  l: number;
  a: number;
  b: number;
};

const D65_WHITE = {
  x: 0.95047,
  y: 1,
  z: 1.08883
};
const beadColorLabCache = new WeakMap<BeadColor, LabColor>();

export function rgbToLab(rgb: RgbColor): LabColor {
  const red = linearizeSrgb(rgb.r / 255);
  const green = linearizeSrgb(rgb.g / 255);
  const blue = linearizeSrgb(rgb.b / 255);
  const x = (red * 0.4124564 + green * 0.3575761 + blue * 0.1804375) / D65_WHITE.x;
  const y = (red * 0.2126729 + green * 0.7151522 + blue * 0.072175) / D65_WHITE.y;
  const z = (red * 0.0193339 + green * 0.119192 + blue * 0.9503041) / D65_WHITE.z;
  const fx = labPivot(x);
  const fy = labPivot(y);
  const fz = labPivot(z);

  return {
    l: normalizeZero(116 * fy - 16),
    a: normalizeZero(500 * (fx - fy)),
    b: normalizeZero(200 * (fy - fz))
  };
}

export function deltaE76(a: LabColor, b: LabColor): number {
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

export function findNearestPerceptualColor(
  rgb: RgbColor,
  palette: BeadColor[],
  cache = new Map<string, BeadColor>()
): BeadColor {
  if (palette.length === 0) {
    throw new Error("Palette cannot be empty.");
  }

  const key = `${rgb.r},${rgb.g},${rgb.b}`;
  const cached = cache.get(key);

  if (cached) {
    return cached;
  }

  const sourceLab = rgbToLab(rgb);
  let nearest = palette[0];
  let nearestDistance = deltaE76(sourceLab, getBeadColorLab(nearest));

  for (let index = 1; index < palette.length; index += 1) {
    const candidate = palette[index];
    const distance = deltaE76(sourceLab, getBeadColorLab(candidate));

    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }

  cache.set(key, nearest);
  return nearest;
}

function getBeadColorLab(color: BeadColor): LabColor {
  const cached = beadColorLabCache.get(color);

  if (cached) {
    return cached;
  }

  const lab = rgbToLab(color.rgb);
  beadColorLabCache.set(color, lab);
  return lab;
}

function linearizeSrgb(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function labPivot(value: number): number {
  const epsilon = 216 / 24389;
  const kappa = 24389 / 27;

  return value > epsilon ? Math.cbrt(value) : (kappa * value + 16) / 116;
}

function normalizeZero(value: number): number {
  return Math.abs(value) < 1e-12 ? 0 : value;
}
