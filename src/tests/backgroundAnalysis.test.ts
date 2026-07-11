import { describe, expect, test } from "vitest";
import { analyzeBackground } from "../lib/image/backgroundAnalysis";
import type { BackgroundCellFeature } from "../types/processing";
import type { RgbColor } from "../types/bead";

function feature(
  rgb: RgbColor,
  overrides: Partial<Omit<BackgroundCellFeature, "rgb">> = {}
): BackgroundCellFeature {
  return {
    rgb,
    transparentCoverage: 0,
    outlineCoverage: 0,
    saturatedCoverage: 0,
    ...overrides
  };
}

function whiteFeature(
  overrides: Partial<Omit<BackgroundCellFeature, "rgb">> = {}
): BackgroundCellFeature {
  return feature({ r: 255, g: 255, b: 255 }, overrides);
}

function featureGrid(
  width: number,
  height: number,
  cell: BackgroundCellFeature
): BackgroundCellFeature[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ ...cell, rgb: { ...cell.rgb } }))
  );
}

function enclosedWhiteFeatureGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(7, 7, whiteFeature());
  const outline = feature({ r: 20, g: 20, b: 20 }, { outlineCoverage: 1 });

  for (let index = 2; index <= 4; index += 1) {
    grid[2][index] = outline;
    grid[4][index] = outline;
    grid[index][2] = outline;
    grid[index][4] = outline;
  }

  return grid;
}

function subjectTouchingTopEdgeGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(7, 7, whiteFeature());
  const subject = feature(
    { r: 242, g: 45, b: 62 },
    { saturatedCoverage: 0.8 }
  );

  grid[0][3] = subject;

  return grid;
}

function noisyBackgroundGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(9, 9, feature({ r: 220, g: 234, b: 241 }));

  for (let y = 1; y < 8; y += 1) {
    for (let x = 1; x < 8; x += 1) {
      const variation = (x + y) * 2;
      grid[y][x] = feature({
        r: 220 - variation,
        g: 234 - variation,
        b: 241 - variation
      });
    }
  }

  return grid;
}

describe("background analysis", () => {
  test("marks transparent edge-connected cells as background", () => {
    const grid = featureGrid(7, 7, whiteFeature({ transparentCoverage: 1 }));
    const result = analyzeBackground(grid, "balanced");

    expect(result.backgroundCells).toBe(49);
    expect(result.mask.every((row) => row.every(Boolean))).toBe(true);
  });

  test("grows through a smooth colored gradient", () => {
    const grid = Array.from({ length: 9 }, (_, y) =>
      Array.from({ length: 9 }, () =>
        feature({ r: 205 - y * 4, g: 235 - y * 3, b: 248 - y * 2 })
      )
    );
    const result = analyzeBackground(grid, "balanced");

    expect(result.backgroundCells).toBe(81);
  });

  test("does not cross a closed dark outline into enclosed white", () => {
    const grid = enclosedWhiteFeatureGrid();
    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[0][0]).toBe(true);
    expect(result.mask[3][3]).toBe(false);
  });

  test("does not classify a saturated subject touching one edge as background", () => {
    const grid = subjectTouchingTopEdgeGrid();
    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[0][3]).toBe(false);
    expect(result.mask[6][0]).toBe(true);
  });

  test("tolerance masks are monotonic", () => {
    const grid = noisyBackgroundGrid();
    const conservative = analyzeBackground(grid, "conservative").backgroundCells;
    const balanced = analyzeBackground(grid, "balanced").backgroundCells;
    const broad = analyzeBackground(grid, "broad").backgroundCells;

    expect(conservative).toBeLessThanOrEqual(balanced);
    expect(balanced).toBeLessThanOrEqual(broad);
  });

  test("fills an isolated one-cell hole without outline evidence", () => {
    const grid = featureGrid(5, 5, whiteFeature());
    grid[2][2] = feature({ r: 150, g: 150, b: 150 });

    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[2][2]).toBe(true);
  });

  test("returns stable counts, detected color, and bounded confidence", () => {
    const grid = featureGrid(5, 4, feature({ r: 220, g: 234, b: 241 }));

    const result = analyzeBackground(grid, "balanced");

    expect(result.detectedColor).toEqual({ r: 220, g: 234, b: 241 });
    expect(result.backgroundCells + result.foregroundCells).toBe(20);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });
});
