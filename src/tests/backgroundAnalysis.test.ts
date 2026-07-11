import { describe, expect, test } from "vitest";
import { deltaE76, rgbToLab } from "../lib/color/lab";
import {
  analyzeBackground,
  applyBackgroundMode,
  isCanonicalFilledBackgroundSample
} from "../lib/image/backgroundAnalysis";
import type {
  BackgroundAnalysis,
  BackgroundCellFeature,
  GridSample
} from "../types/processing";
import type { RgbColor } from "../types/bead";
import type { BackgroundTolerance } from "../types/settings";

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

function enclosedWhiteFeatureGrid(
  outlineCoverage: number
): BackgroundCellFeature[][] {
  const grid = featureGrid(7, 7, whiteFeature());
  const outline = feature(
    { r: 248, g: 248, b: 248 },
    { outlineCoverage }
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

type ThresholdBoundary = {
  mode: BackgroundTolerance;
  strong: { threshold: number; inside: number; outside: number };
  weak: { threshold: number; inside: number; outside: number };
  local: {
    threshold: number;
    anchor: number;
    inside: number;
    outside: number;
  };
};

const THRESHOLD_BOUNDARIES = [
  {
    mode: "conservative",
    strong: { threshold: 5, inside: 187, outside: 186 },
    weak: { threshold: 10, inside: 173, outside: 172 },
    local: { threshold: 5, anchor: 178, inside: 167, outside: 164 }
  },
  {
    mode: "balanced",
    strong: { threshold: 8, inside: 179, outside: 178 },
    weak: { threshold: 18, inside: 152, outside: 151 },
    local: { threshold: 8, anchor: 156, inside: 137, outside: 135 }
  },
  {
    mode: "broad",
    strong: { threshold: 12, inside: 168, outside: 167 },
    weak: { threshold: 28, inside: 126, outside: 125 },
    local: { threshold: 12, anchor: 130, inside: 102, outside: 99 }
  }
] satisfies ThresholdBoundary[];

function strongBoundaryGrid(inside: number, outside: number): BackgroundCellFeature[][] {
  const grid = borderedBarrierGrid(7, 5, gray(200));
  const barrier = feature(gray(0), { outlineCoverage: 1 });

  for (const x of [1, 3, 5]) {
    grid[0][x] = barrier;
  }

  grid[0][2] = feature(gray(inside));
  grid[0][4] = feature(gray(outside));

  return grid;
}

function weakBoundaryGrid(inside: number, outside: number): BackgroundCellFeature[][] {
  const grid = borderedBarrierGrid(7, 5, gray(200));

  grid[1][2] = feature(gray(inside));
  grid[1][4] = feature(gray(outside));

  return grid;
}

function localBoundaryGrid(
  anchor: number,
  inside: number,
  outside: number
): BackgroundCellFeature[][] {
  const grid = borderedBarrierGrid(7, 5, gray(200));

  grid[1][2] = feature(gray(anchor));
  grid[2][2] = feature(gray(inside));
  grid[1][4] = feature(gray(anchor));
  grid[2][4] = feature(gray(outside));

  return grid;
}

function connectedCompetingBorderClusterGrid(): BackgroundCellFeature[][] {
  const preferred = { r: 220, g: 234, b: 241 };
  const grid = featureGrid(7, 7, feature(gray(200)));
  let borderIndex = 0;

  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      if (x === 0 || y === 0 || x === 6 || y === 6) {
        grid[y][x] = feature(distinctBorderRgb(borderIndex), {
          outlineCoverage: 1
        });
        borderIndex += 1;
      }
    }
  }

  grid[0][0] = feature(preferred);
  grid[0][1] = feature(preferred);
  grid[1][1] = feature(preferred);

  for (let x = 1; x < 6; x += 1) {
    grid[6][x] = feature(gray(120));
  }

  return grid;
}

function disconnectedSameBinBorderGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(5, 5, feature(gray(200)));
  let borderIndex = 0;

  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      if (x === 0 || y === 0 || x === 4 || y === 4) {
        grid[y][x] = feature(distinctBorderRgb(borderIndex), {
          outlineCoverage: 1
        });
        borderIndex += 1;
      }
    }
  }

  for (const x of [0, 1, 2]) {
    grid[0][x] = feature(gray(200));
  }
  grid[4][4] = feature(gray(200), { saturatedCoverage: 0.35 });

  return grid;
}

function distinctBorderRgb(index: number): RgbColor {
  const channelValues = [0, 128, 255];

  return {
    r: channelValues[index % 3],
    g: channelValues[Math.floor(index / 3) % 3],
    b: channelValues[Math.floor(index / 9) % 3]
  };
}

function smoothThreeSideBackgroundGrid(): BackgroundCellFeature[][] {
  const width = 20;
  const height = 20;
  const grid = featureGrid(width, height, feature(gray(122)));

  for (let y = 0; y < height; y += 1) {
    for (let x = 1; x < width; x += 1) {
      const horizontal = (50 * (x - 1)) / (width - 2);
      const vertical = (50 * y) / (height - 1);
      grid[y][x] = feature(gray(Math.round(140 + horizontal + vertical)));
    }
  }

  return grid;
}

function lowConfidenceFallbackGrid(): BackgroundCellFeature[][] {
  const grid = connectedCompetingBorderClusterGrid();

  for (let y = 1; y <= 2; y += 1) {
    for (let x = 1; x <= 2; x += 1) {
      grid[y][x] = feature(gray(200));
    }
  }

  return grid;
}

function lowConfidenceOpenGrid(): BackgroundCellFeature[][] {
  const grid = featureGrid(5, 5, feature(gray(0), { outlineCoverage: 1 }));
  let borderIndex = 0;

  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      if (x === 0 || y === 0 || x === 4 || y === 4) {
        grid[y][x] = feature(gray(borderIndex * 16), { outlineCoverage: 1 });
        borderIndex += 1;
      }
    }
  }

  grid[0][0] = feature(gray(200));
  grid[0][1] = feature(gray(200));
  grid[1][1] = feature(gray(200));
  grid[1][2] = feature(gray(200));
  grid[2][1] = feature(gray(200));

  return grid;
}

function colorSample(rgb: RgbColor, isEmpty = false): GridSample {
  return {
    candidates: isEmpty
      ? []
      : [
          {
            kind: "color",
            rgb,
            coverage: 1,
            score: 1,
            protected: false
          }
        ],
    confidence: isEmpty ? 0 : 1,
    edgeCoverage: 0,
    backgroundCoverage: 0,
    isEmpty
  };
}

function modeAnalysis(mask: boolean[][]): BackgroundAnalysis {
  const backgroundCells = mask.flat().filter(Boolean).length;
  const totalCells = mask.reduce((sum, row) => sum + row.length, 0);

  return {
    mask,
    detectedColor: { r: 210, g: 220, b: 230 },
    confidence: 1,
    backgroundCells,
    foregroundCells: totalCells - backgroundCells
  };
}

describe("background analysis", () => {
  test("rejects non-rectangular feature grids before analysis", () => {
    const cell = whiteFeature();
    const invalidGrids = [
      [[cell, cell], [cell]],
      [[], [cell]],
      [[cell], [cell, cell], [cell]]
    ];

    for (const grid of invalidGrids) {
      expect(() => analyzeBackground(grid, "balanced")).toThrowError(
        "Background feature grid must be rectangular."
      );
    }
  });

  test("accepts an empty feature grid as a zero-cell result", () => {
    expect(analyzeBackground([], "balanced")).toEqual({
      mask: [],
      detectedColor: { r: 0, g: 0, b: 0 },
      confidence: 0,
      backgroundCells: 0,
      foregroundCells: 0
    });
  });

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

  test("uses outline coverage at the exact boundary to block an enclosure", () => {
    const protectedResult = analyzeBackground(
      enclosedWhiteFeatureGrid(0.25),
      "balanced"
    );
    const belowBoundaryResult = analyzeBackground(
      enclosedWhiteFeatureGrid(0.249),
      "balanced"
    );

    expect(protectedResult.mask[0][0]).toBe(true);
    expect(protectedResult.mask[3][3]).toBe(false);
    expect(belowBoundaryResult.mask[2][3]).toBe(true);
    expect(belowBoundaryResult.mask[3][3]).toBe(true);
  });

  test("does not classify a saturated subject touching one edge as background", () => {
    const grid = subjectTouchingTopEdgeGrid();
    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[0][3]).toBe(false);
    expect(result.mask[0][5]).toBe(true);
    expect(result.mask[6][0]).toBe(true);
  });

  for (const boundary of THRESHOLD_BOUNDARIES) {
    test(`${boundary.mode} strong threshold ${boundary.strong.threshold} has exact seed boundaries`, () => {
      const background = gray(200);
      const insideDistance = distanceFrom(background, gray(boundary.strong.inside));
      const outsideDistance = distanceFrom(background, gray(boundary.strong.outside));

      expect(insideDistance).toBeGreaterThan(boundary.strong.threshold - 1);
      expect(insideDistance).toBeLessThanOrEqual(boundary.strong.threshold);
      expect(outsideDistance).toBeGreaterThan(boundary.strong.threshold);
      expect(outsideDistance).toBeLessThanOrEqual(boundary.strong.threshold + 1);

      const result = analyzeBackground(
        strongBoundaryGrid(boundary.strong.inside, boundary.strong.outside),
        boundary.mode
      );

      expect(result.mask[0][2]).toBe(true);
      expect(result.mask[0][4]).toBe(false);
      expect(result.backgroundCells).toBe(16);
    });

    test(`${boundary.mode} weak threshold ${boundary.weak.threshold} has exact global boundaries`, () => {
      const background = gray(200);
      const insideDistance = distanceFrom(background, gray(boundary.weak.inside));
      const outsideDistance = distanceFrom(background, gray(boundary.weak.outside));

      expect(insideDistance).toBeGreaterThan(boundary.weak.threshold - 1);
      expect(insideDistance).toBeLessThanOrEqual(boundary.weak.threshold);
      expect(insideDistance).toBeGreaterThan(boundary.local.threshold);
      expect(outsideDistance).toBeGreaterThan(boundary.weak.threshold);
      expect(outsideDistance).toBeLessThanOrEqual(boundary.weak.threshold + 1);

      const result = analyzeBackground(
        weakBoundaryGrid(boundary.weak.inside, boundary.weak.outside),
        boundary.mode
      );

      expect(result.mask[1][2]).toBe(true);
      expect(result.mask[1][4]).toBe(false);
      expect(result.backgroundCells).toBe(21);
    });

    test(`${boundary.mode} local threshold ${boundary.local.threshold} has exact neighbor boundaries`, () => {
      const background = gray(200);
      const anchor = gray(boundary.local.anchor);
      const inside = gray(boundary.local.inside);
      const outside = gray(boundary.local.outside);
      const anchorGlobalDistance = distanceFrom(background, anchor);
      const insideGlobalDistance = distanceFrom(background, inside);
      const outsideGlobalDistance = distanceFrom(background, outside);
      const insideLocalDistance = distanceFrom(anchor, inside);
      const outsideLocalDistance = distanceFrom(anchor, outside);

      expect(anchorGlobalDistance).toBeGreaterThan(boundary.strong.threshold);
      expect(anchorGlobalDistance).toBeLessThanOrEqual(boundary.weak.threshold);
      expect(insideGlobalDistance).toBeGreaterThan(boundary.weak.threshold);
      expect(outsideGlobalDistance).toBeGreaterThan(boundary.weak.threshold);
      expect(insideLocalDistance).toBeGreaterThan(boundary.local.threshold - 1);
      expect(insideLocalDistance).toBeLessThanOrEqual(boundary.local.threshold);
      expect(outsideLocalDistance).toBeGreaterThan(boundary.local.threshold);
      expect(outsideLocalDistance).toBeLessThanOrEqual(boundary.local.threshold + 1);

      const result = analyzeBackground(
        localBoundaryGrid(
          boundary.local.anchor,
          boundary.local.inside,
          boundary.local.outside
        ),
        boundary.mode
      );

      expect(result.mask[1][2]).toBe(true);
      expect(result.mask[2][2]).toBe(true);
      expect(result.mask[1][4]).toBe(true);
      expect(result.mask[2][4]).toBe(false);
      expect(result.backgroundCells).toBe(23);
    });
  }

  test("fills an isolated one-cell hole without outline evidence", () => {
    const grid = featureGrid(5, 5, whiteFeature());
    grid[2][2] = feature({ r: 150, g: 150, b: 150 });

    const result = analyzeBackground(grid, "balanced");

    expect(result.mask[2][2]).toBe(true);
  });

  test("preserves a saturated one-cell subject instead of filling it as a hole", () => {
    const protectedGrid = featureGrid(5, 5, whiteFeature());
    const belowBoundaryGrid = featureGrid(5, 5, whiteFeature());
    protectedGrid[2][2] = feature(
      { r: 255, g: 0, b: 0 },
      { saturatedCoverage: 0.35 }
    );
    belowBoundaryGrid[2][2] = feature(
      { r: 255, g: 0, b: 0 },
      { saturatedCoverage: 0.349 }
    );

    const protectedResult = analyzeBackground(protectedGrid, "balanced");
    const belowBoundaryResult = analyzeBackground(belowBoundaryGrid, "balanced");

    expect(protectedResult.mask[2][2]).toBe(false);
    expect(protectedResult.backgroundCells).toBe(24);
    expect(belowBoundaryResult.mask[2][2]).toBe(true);
  });

  test("returns stable counts, detected color, and bounded confidence", () => {
    const grid = featureGrid(5, 4, feature({ r: 220, g: 234, b: 241 }));

    const result = analyzeBackground(grid, "balanced");

    expect(result.detectedColor).toEqual({ r: 220, g: 234, b: 241 });
    expect(result.backgroundCells + result.foregroundCells).toBe(20);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });

  test("uses connected distinct-side support to beat a larger one-side component", () => {
    const grid = connectedCompetingBorderClusterGrid();
    const first = analyzeBackground(grid, "balanced");
    const second = analyzeBackground(grid, "balanced");

    expect(first.detectedColor).toEqual({ r: 220, g: 234, b: 241 });
    expect(first.mask[1][1]).toBe(true);
    expect(first.mask[6][3]).toBe(false);
    expect(first.confidence).toBeCloseTo(4 / 28);
    expect(first).toEqual(second);
  });

  test("keeps disconnected border regions in the same Lab bin separate", () => {
    const result = analyzeBackground(disconnectedSameBinBorderGrid(), "balanced");

    expect(result.detectedColor).toEqual(gray(200));
    expect(result.confidence).toBe(0.25);
    expect(result.mask[4][4]).toBe(false);
  });

  test("prefers a smooth three-side background over a uniform one-edge neutral subject", () => {
    const grid = smoothThreeSideBackgroundGrid();
    const first = analyzeBackground(grid, "balanced");
    const second = analyzeBackground(grid, "balanced");

    expect(first.mask.every((row) => row.every(Boolean))).toBe(false);
    expect(first.detectedColor.r).toBeGreaterThan(140);
    expect(first.mask.every((row) => row[0] === false)).toBe(true);
    expect(first.mask[0][19]).toBe(true);
    expect(first.mask[19][19]).toBe(true);
    expect(first.backgroundCells).toBe(380);
    expect(first.confidence).toBe(0.7375);
    expect(first).toEqual(second);
  });

  test("uses conservative thresholds for every requested low-confidence tolerance", () => {
    const grid = lowConfidenceFallbackGrid();
    const conservative = analyzeBackground(grid, "conservative");
    const balanced = analyzeBackground(grid, "balanced");
    const broad = analyzeBackground(grid, "broad");

    expect(conservative.confidence).toBeLessThan(0.45);
    expect(balanced.confidence).toBe(conservative.confidence);
    expect(broad.confidence).toBe(conservative.confidence);
    expect(balanced.mask).toEqual(conservative.mask);
    expect(broad.mask).toEqual(conservative.mask);
    expect(balanced.backgroundCells).toBe(conservative.backgroundCells);
    expect(broad.backgroundCells).toBe(conservative.backgroundCells);
    expect(broad.backgroundCells).toBeLessThan(16);
  });

  test("computes low confidence from border support before flood results", () => {
    const openGrid = lowConfidenceOpenGrid();
    const protectedGrid = lowConfidenceOpenGrid();

    for (const [x, y] of [
      [1, 1],
      [2, 1],
      [1, 2]
    ]) {
      protectedGrid[y][x] = feature(protectedGrid[y][x].rgb, {
        outlineCoverage: 1
      });
    }

    const open = analyzeBackground(openGrid, "broad");
    const protectedResult = analyzeBackground(protectedGrid, "broad");

    expect(open.backgroundCells).toBeGreaterThan(protectedResult.backgroundCells);
    expect(open.confidence).toBeLessThan(0.45);
    expect(protectedResult.confidence).toBe(open.confidence);
  });
});

describe("background mode application", () => {
  const white = { r: 255, g: 255, b: 255 };
  const sourceBackground = { r: 210, g: 220, b: 230 };
  const fill = { r: 38, g: 160, b: 120 };

  test("recognizes only the canonical synthetic filled-background sample", () => {
    const canonical = applyBackgroundMode(
      [[colorSample(sourceBackground)]],
      modeAnalysis([[true]]),
      "color",
      fill
    )[0][0];
    const candidate = canonical.candidates[0];

    expect(isCanonicalFilledBackgroundSample(canonical)).toBe(true);

    const noncanonicalSamples: GridSample[] = [
      { ...canonical, isEmpty: true },
      { ...canonical, confidence: 0.999999 },
      { ...canonical, edgeCoverage: 0.000001 },
      { ...canonical, backgroundCoverage: 0.999999 },
      { ...canonical, candidates: [{ ...candidate, kind: "color" }] },
      { ...canonical, candidates: [{ ...candidate, protected: false }] },
      { ...canonical, candidates: [{ ...candidate, coverage: 0.999999 }] },
      { ...canonical, candidates: [{ ...candidate, score: 0.999999 }] },
      { ...canonical, candidates: [candidate, { ...candidate, score: 0.01 }] }
    ];

    for (const sample of noncanonicalSamples) {
      expect(isCanonicalFilledBackgroundSample(sample)).toBe(false);
    }
  });

  test.each([
    ["preserve", sourceBackground, false],
    ["empty", undefined, true],
    ["white-beads", white, false],
    ["color", fill, false]
  ] as const)("applies %s only to masked cells", (mode, expectedRgb, expectedEmpty) => {
    const samples = [[colorSample(sourceBackground), colorSample(white)]];
    const result = applyBackgroundMode(
      samples,
      modeAnalysis([[true, false]]),
      mode,
      fill
    );

    expect(result[0][0].isEmpty).toBe(expectedEmpty);
    expect(result[0][0].candidates[0]?.rgb).toEqual(expectedRgb);
    expect(result[0][0].backgroundCoverage).toBe(1);
    expect(result[0][1]).toEqual(samples[0][1]);
    expect(result[0][1].candidates[0].rgb).toEqual(white);

    if (mode === "empty") {
      expect(result[0][0]).toEqual({
        candidates: [],
        confidence: 1,
        edgeCoverage: 0,
        backgroundCoverage: 1,
        isEmpty: true
      });
    } else if (mode === "white-beads" || mode === "color") {
      expect(result[0][0].candidates).toEqual([
        {
          kind: "background",
          rgb: expectedRgb,
          coverage: 1,
          score: 1,
          protected: true
        }
      ]);
    }
  });

  test.each(["preserve", "empty", "white-beads", "color"] as const)(
    "keeps enclosed actual white unchanged in %s mode",
    (mode) => {
      const samples = [
        [colorSample(sourceBackground), colorSample(sourceBackground), colorSample(sourceBackground)],
        [colorSample(sourceBackground), colorSample(white), colorSample(sourceBackground)],
        [colorSample(sourceBackground), colorSample(sourceBackground), colorSample(sourceBackground)]
      ];
      const result = applyBackgroundMode(
        samples,
        modeAnalysis([
          [true, true, true],
          [true, false, true],
          [true, true, true]
        ]),
        mode,
        fill
      );

      expect(result[1][1].candidates).toEqual([
        {
          kind: "color",
          rgb: white,
          coverage: 1,
          score: 1,
          protected: false
        }
      ]);
      expect(result[1][1].isEmpty).toBe(false);
      expect(result[1][1].backgroundCoverage).toBe(0);
    }
  );

  test("preserves source-transparent cells and deeply clones masked and unmasked paths", () => {
    const samples = [[
      colorSample(sourceBackground),
      colorSample(white),
      colorSample(white, true)
    ]];
    const original = samples.map((row) =>
      row.map((sample) => ({
        ...sample,
        candidates: sample.candidates.map((candidate) => ({
          ...candidate,
          rgb: { ...candidate.rgb }
        }))
      }))
    );
    const result = applyBackgroundMode(
      samples,
      modeAnalysis([[true, false, true]]),
      "preserve",
      fill
    );

    expect(result[0][2].isEmpty).toBe(true);
    expect(result).toEqual([
      [
        { ...samples[0][0], backgroundCoverage: 1 },
        samples[0][1],
        { ...samples[0][2], backgroundCoverage: 1 }
      ]
    ]);
    expect(result).not.toBe(samples);
    expect(result[0]).not.toBe(samples[0]);

    for (const x of [0, 1]) {
      expect(result[0][x]).not.toBe(samples[0][x]);
      expect(result[0][x].candidates).not.toBe(samples[0][x].candidates);
      expect(result[0][x].candidates[0]).not.toBe(samples[0][x].candidates[0]);
      expect(result[0][x].candidates[0].rgb).not.toBe(samples[0][x].candidates[0].rgb);
    }

    result[0][0].candidates[0].rgb.r = 0;
    result[0][1].candidates[0].rgb.g = 0;
    expect(samples).toEqual(original);
  });
});
