import { describe, expect, test } from "vitest";
import { generatePattern } from "../lib/beads/generatePattern";
import type { BeadColor } from "../types/bead";
import type { GeneratorSettings } from "../types/settings";

const palette: BeadColor[] = [
  {
    id: "white",
    code: "W",
    name: "White",
    hex: "#FFFFFF",
    rgb: { r: 255, g: 255, b: 255 }
  },
  {
    id: "black",
    code: "K",
    name: "Black",
    hex: "#000000",
    rgb: { r: 0, g: 0, b: 0 }
  },
  {
    id: "red",
    code: "R",
    name: "Red",
    hex: "#F52337",
    rgb: { r: 245, g: 35, b: 55 }
  },
  {
    id: "near-red",
    code: "R2",
    name: "Near red",
    hex: "#F13D4A",
    rgb: { r: 241, g: 61, b: 74 }
  },
  {
    id: "blue",
    code: "U",
    name: "Blue",
    hex: "#1557A8",
    rgb: { r: 21, g: 87, b: 168 }
  }
];

const settings: GeneratorSettings = {
  width: 2,
  height: 2,
  paletteId: "test",
  maxColors: 16,
  cropMode: "contain",
  backgroundColor: "#ffffff",
  imageMode: "cartoon",
  colorDetail: "standard",
  backgroundMode: "white-beads",
  backgroundTolerance: "balanced",
  smallColorMergeCount: 0,
  isolatedCleanupCount: 0,
  showGrid: true,
  showColorCode: false,
  boardWidth: 29,
  boardHeight: 29
};

describe("generatePattern", () => {
  test("creates a stable cell grid and material totals", () => {
    const imageData = createImageData(2, 2, (x, y) =>
      (x + y) % 2 === 0 ? [255, 255, 255] : [0, 0, 0]
    );
    const first = generatePattern(imageData, settings, palette);
    const second = generatePattern(imageData, settings, palette);

    expect(first.cells).toHaveLength(2);
    expect(first.cells[0]).toHaveLength(2);
    expect(first.totalBeads).toBe(4);
    expect(Object.values(first.colorCounts).reduce((sum, count) => sum + count, 0)).toBe(4);
    expect(second).toEqual(first);
  });

  test("does not exceed the requested maximum colors", () => {
    const imageData = createImageData(2, 2, (x, y) => {
      const colors: Array<[number, number, number]> = [
        [255, 255, 255],
        [0, 0, 0],
        [245, 35, 55],
        [21, 87, 168]
      ];
      return colors[y * 2 + x];
    });

    expect(generatePattern(imageData, { ...settings, maxColors: 2 }, palette).palette.length)
      .toBeLessThanOrEqual(2);
  });

  test("merges a globally rare near color only when explicitly enabled", () => {
    const imageData = createImageData(4, 1, (x) =>
      x === 3 ? [241, 61, 74] : [245, 35, 55]
    );
    const disabled = generatePattern(
      imageData,
      { ...settings, width: 4, height: 1, smallColorMergeCount: 0 },
      palette
    );
    const enabled = generatePattern(
      imageData,
      { ...settings, width: 4, height: 1, smallColorMergeCount: 2 },
      palette
    );

    expect(Object.keys(disabled.colorCounts)).toHaveLength(1);
    expect(Object.keys(enabled.colorCounts)).toHaveLength(1);
  });

  test("cleans a surrounded one-cell island when explicitly enabled", () => {
    const imageData = createImageData(3, 3, (x, y) =>
      x === 1 && y === 1 ? [21, 87, 168] : [255, 255, 255]
    );
    const disabled = generatePattern(
      imageData,
      { ...settings, width: 3, height: 3, isolatedCleanupCount: 0 },
      palette
    );
    const enabled = generatePattern(
      imageData,
      { ...settings, width: 3, height: 3, isolatedCleanupCount: 1 },
      palette
    );

    expect(disabled.cells[1][1].colorId).toBe("blue");
    expect(enabled.cells[1][1].colorId).toBe("white");
  });

  test("checks a uniform 300 x 300 photo component without shifting a queue", () => {
    const imageData = createImageData(300, 300, () => [245, 35, 55]);
    const { result: pattern, shiftCount } = countArrayShifts(() =>
      generatePattern(imageData, {
        ...settings,
        width: 300,
        height: 300,
        imageMode: "photo",
        backgroundMode: "preserve",
        maxColors: 1,
        smallColorMergeCount: 0,
        isolatedCleanupCount: 1
      }, palette)
    );

    expect(shiftCount).toBe(0);
    expect(pattern.totalBeads).toBe(90_000);
    expect(pattern.emptyCells).toBe(0);
    expect(pattern.colorCounts).toEqual({ red: 90_000 });
  }, 10_000);

  test("rejects mismatched ImageData dimensions", () => {
    const imageData = createImageData(1, 1, () => [255, 255, 255]);

    expect(() => generatePattern(imageData, settings, palette)).toThrow(
      "ImageData dimensions must match generator settings."
    );
  });
});

function createImageData(
  width: number,
  height: number,
  getPixel: (x: number, y: number) => [number, number, number]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const [red, green, blue] = getPixel(x, y);
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = 255;
    }
  }

  return {
    data,
    width,
    height,
    colorSpace: "srgb" as PredefinedColorSpace
  };
}

function countArrayShifts<T>(run: () => T): { result: T; shiftCount: number } {
  const originalShift = Array.prototype.shift;
  let shiftCount = 0;
  Array.prototype.shift = function countedShift<Item>(this: Item[]): Item | undefined {
    shiftCount += 1;
    return originalShift.call(this) as Item | undefined;
  };

  try {
    return { result: run(), shiftCount };
  } finally {
    Array.prototype.shift = originalShift;
  }
}
