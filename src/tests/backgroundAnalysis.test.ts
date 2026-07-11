import { describe, expect, test } from "vitest";
import { deltaE76, rgbToLab } from "../lib/color/lab";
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
  const outline = feature(
    { r: 248, g: 248, b: 248 },
    { outlineCoverage: 0.25 }
  );

  for (let index = 2; index <= 4; index += 1) {
    grid[2][index] = outline;
    grid[4][index] = outline;
    grid[index][2] = outline;
    grid[index][4] = outline;
  }

  return grid;
}

function subjectTouchingTopEdgeGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(7, 7, feature({ r: 200, g: 200, b: 200 }));
  const subject = feature(
    { r: 186, g: 186, b: 186 },
    { saturatedCoverage: 0.35 }
  );

  grid[0][3] = subject;
  grid[0][5] = feature(
    { r: 186, g: 186, b: 186 },
    { saturatedCoverage: 0.349 }
  );

  return grid;
}

function borderedBarrierGrid(
  width: number,
  height: number,
  background: RgbColor
): BackgroundCellFeature[][] {
  const grid = featureGrid(
    width,
    height,
    feature({ r: 0, g: 0, b: 0 }, { outlineCoverage: 1 })
  );

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (y === 0 || x === width - 1 || y === height - 1 || x === 0) {
        grid[y][x] = feature(background);
      }
    }
  }

  return grid;
}

function gray(value: number): RgbColor {
  return { r: value, g: value, b: value };
}

function distanceFrom(background: RgbColor, candidate: RgbColor): number {
  return deltaE76(rgbToLab(background), rgbToLab(candidate));
}

function strongThresholdGrid(): BackgroundCellFeature[][] {
  const grid = borderedBarrierGrid(11, 5, gray(200));
  const barrier = feature(gray(0), { outlineCoverage: 1 });

  for (const x of [1, 3, 5, 7, 9]) {
    grid[0][x] = barrier;
  }

  grid[0][2] = feature(gray(187));
  grid[0][4] = feature(gray(186));
  grid[0][6] = feature(gray(178));
  grid[0][8] = feature(gray(167));

  return grid;
}

function weakThresholdGrid(): BackgroundCellFeature[][] {
  const grid = borderedBarrierGrid(11, 5, gray(200));

  grid[1][2] = feature(gray(173));
  grid[1][4] = feature(gray(152));
  grid[1][6] = feature(gray(126));
  grid[1][8] = feature(gray(125));

  return grid;
}

function competingBorderClusterGrid(): BackgroundCellFeature[][] {
  const supported = { r: 220, g: 234, b: 241 };
  const firstTie = gray(120);
  const grid = featureGrid(4, 4, feature(supported));

  grid[0][0] = feature(gray(0));
  grid[0][1] = feature(firstTie);
  grid[0][2] = feature(firstTie);
  grid[0][3] = whiteFeature();
  grid[1][0] = feature({ r: 255, g: 0, b: 0 });
  grid[1][3] = feature(supported);
  grid[2][0] = feature(supported);
  grid[2][3] = feature({ r: 0, g: 255, b: 0 });
  grid[3][0] = feature({ r: 0, g: 0, b: 255 });
  grid[3][1] = feature({ r: 255, g: 255, b: 0 });
  grid[3][2] = feature({ r: 0, g: 255, b: 255 });
  grid[3][3] = feature({ r: 255, g: 0, b: 255 });

  return grid;
}

describe("background analysis", () => {
  test("marks transparent edge-connected cells as background", () => {
    const grid = featureGrid(7, 7, whiteFeature({ transparentCoverage: 1 }));
    const result = analyzeBackground(grid, "balanced");

    expect(result.backgroundCells).toBe(49);
    expect(result.mask.every((row) => row.every(Boolean))).toBe(true);
  });

  test("uses transparent coverage at the exact boundary as the only seed evidence", () => {
    const grid = featureGrid(5, 5, whiteFeature());
    grid[0][1] = feature(gray(0), { transparentCoverage: 0.499 });
    grid[0][3] = feature(gray(0), { transparentCoverage: 0.5 });

    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[0][1]).toBe(false);
    expect(result.mask[0][3]).toBe(true);
    expect(result.backgroundCells).toBe(24);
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

  test("continues locally after a gradient leaves global weak support", () => {
    const background = gray(200);
    const corridor = [gray(200), gray(179), gray(159), gray(140), gray(120)];
    const grid = borderedBarrierGrid(11, 5, background);

    corridor.forEach((rgb, x) => {
      grid[2][x] = feature(rgb);
    });

    const localDistances = corridor.slice(1).map((rgb, index) =>
      distanceFrom(corridor[index], rgb)
    );
    expect(Math.max(...localDistances)).toBeGreaterThan(7.4);
    expect(Math.max(...localDistances)).toBeLessThanOrEqual(8);
    expect(distanceFrom(background, corridor.at(-1)!)).toBeGreaterThan(18);

    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[2][4]).toBe(true);
    expect(result.backgroundCells).toBe(32);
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
    expect(result.mask[0][5]).toBe(true);
    expect(result.mask[6][0]).toBe(true);
  });

  test("applies exact strong thresholds to isolated border seeds", () => {
    const background = gray(200);
    const distances = [187, 186, 178, 167].map((value) =>
      distanceFrom(background, gray(value))
    );
    expect(distances[0]).toBeLessThanOrEqual(5);
    expect(distances[1]).toBeGreaterThan(5);
    expect(distances[1]).toBeLessThanOrEqual(8);
    expect(distances[2]).toBeGreaterThan(8);
    expect(distances[2]).toBeLessThanOrEqual(12);
    expect(distances[3]).toBeGreaterThan(12);

    const grid = strongThresholdGrid();
    const conservative = analyzeBackground(grid, "conservative").backgroundCells;
    const balanced = analyzeBackground(grid, "balanced").backgroundCells;
    const broad = analyzeBackground(grid, "broad").backgroundCells;

    expect(conservative).toBe(20);
    expect(balanced).toBe(21);
    expect(broad).toBe(22);
  });

  test("applies exact weak thresholds with strictly increasing tolerance masks", () => {
    const background = gray(200);
    const distances = [173, 152, 126, 125].map((value) =>
      distanceFrom(background, gray(value))
    );
    expect(distances[0]).toBeLessThanOrEqual(10);
    expect(distances[1]).toBeGreaterThan(10);
    expect(distances[1]).toBeLessThanOrEqual(18);
    expect(distances[2]).toBeGreaterThan(18);
    expect(distances[2]).toBeLessThanOrEqual(28);
    expect(distances[3]).toBeGreaterThan(28);

    const grid = weakThresholdGrid();
    const conservative = analyzeBackground(grid, "conservative").backgroundCells;
    const balanced = analyzeBackground(grid, "balanced").backgroundCells;
    const broad = analyzeBackground(grid, "broad").backgroundCells;

    expect(conservative).toBe(29);
    expect(balanced).toBe(30);
    expect(broad).toBe(31);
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

  test("uses distinct-side support to break a border-cluster tie deterministically", () => {
    const grid = competingBorderClusterGrid();
    const first = analyzeBackground(grid, "balanced");
    const second = analyzeBackground(grid, "balanced");

    expect(first.detectedColor).toEqual({ r: 220, g: 234, b: 241 });
    expect(first.mask[1][1]).toBe(true);
    expect(first.mask[0][1]).toBe(false);
    expect(first.confidence).toBe(0.25);
    expect(first).toEqual(second);
  });
});
