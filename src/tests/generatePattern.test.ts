import { describe, expect, test } from "vitest";
import type { BeadColor } from "../types/bead";
import type { GeneratorSettings } from "../types/settings";
import { generatePattern } from "../lib/beads/generatePattern";

const palette: BeadColor[] = [
  {
    id: "A01",
    code: "A01",
    name: "White",
    hex: "#FFFFFF",
    rgb: { r: 255, g: 255, b: 255 }
  },
  {
    id: "A02",
    code: "A02",
    name: "Black",
    hex: "#000000",
    rgb: { r: 0, g: 0, b: 0 }
  },
  {
    id: "A03",
    code: "A03",
    name: "Red",
    hex: "#FF0000",
    rgb: { r: 255, g: 0, b: 0 }
  }
];

const settings = {
  width: 2,
  height: 2,
  maxColors: 2,
  cropMode: "cover",
  backgroundColor: "#FFFFFF",
  showGrid: true,
  showColorCode: true,
  boardWidth: 29,
  boardHeight: 29,
  dithering: "none"
} satisfies Omit<GeneratorSettings, "maxColors"> & { maxColors: number };

const imageData = {
  data: new Uint8ClampedArray([
    255, 255, 255, 255,
    255, 255, 255, 255,
    0, 0, 0, 255,
    250, 0, 0, 255
  ]),
  width: 2,
  height: 2,
  colorSpace: "srgb" as PredefinedColorSpace
} as ImageData;

describe("generatePattern", () => {
  test("creates a 2 x 2 cell grid", () => {
    const pattern = generatePattern(imageData, settings, palette);

    expect(pattern.width).toBe(2);
    expect(pattern.height).toBe(2);
    expect(pattern.cells).toHaveLength(2);
    expect(pattern.cells[0]).toHaveLength(2);
  });

  test("counts total beads", () => {
    expect(generatePattern(imageData, settings, palette).totalBeads).toBe(4);
  });

  test("counts colors after max color selection", () => {
    expect(generatePattern(imageData, settings, palette).colorCounts).toEqual({
      A01: 2,
      A02: 2
    });
  });

  test("does not exceed maxColors", () => {
    expect(generatePattern(imageData, settings, palette).palette).toHaveLength(2);
  });

  test("returns stable output", () => {
    const first = generatePattern(imageData, settings, palette);
    const second = generatePattern(imageData, settings, palette);

    expect(second).toEqual(first);
  });
});
