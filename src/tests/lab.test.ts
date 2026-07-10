import { describe, expect, test } from "vitest";
import { deltaE76, findNearestPerceptualColor, rgbToLab } from "../lib/color/lab";
import type { BeadColor } from "../types/bead";

const palette: BeadColor[] = [
  {
    id: "vivid-red",
    code: "R1",
    name: "Vivid red",
    hex: "#F52337",
    rgb: { r: 245, g: 35, b: 55 }
  },
  {
    id: "brown-red",
    code: "R2",
    name: "Brown red",
    hex: "#8C3C28",
    rgb: { r: 140, g: 60, b: 40 }
  }
];

describe("Lab color", () => {
  test("maps sRGB white and black to Lab anchors", () => {
    const white = rgbToLab({ r: 255, g: 255, b: 255 });
    const black = rgbToLab({ r: 0, g: 0, b: 0 });

    expect(white.l).toBeCloseTo(100, 3);
    expect(white.a).toBeCloseTo(0, 2);
    expect(white.b).toBeCloseTo(0, 2);
    expect(black).toEqual({ l: 0, a: 0, b: 0 });
  });

  test("measures a nearby red as closer than a brown red", () => {
    const red = rgbToLab({ r: 245, g: 35, b: 55 });
    const nearbyRed = rgbToLab({ r: 250, g: 40, b: 60 });
    const brownRed = rgbToLab({ r: 140, g: 60, b: 40 });

    expect(deltaE76(red, nearbyRed)).toBeLessThan(deltaE76(red, brownRed));
  });

  test("returns a stable perceptual palette match and caches it", () => {
    const cache = new Map<string, BeadColor>();
    const rgb = { r: 247, g: 38, b: 58 };

    expect(findNearestPerceptualColor(rgb, palette, cache).id).toBe("vivid-red");
    expect(findNearestPerceptualColor(rgb, palette, cache).id).toBe("vivid-red");
    expect(cache.size).toBe(1);
  });
});
