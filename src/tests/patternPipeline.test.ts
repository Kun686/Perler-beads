import { describe, expect, test } from "vitest";
import { generatePatternFromSamples } from "../lib/beads/generatePattern";
import { buildMaterialsCsv } from "../lib/export/exportCsv";
import { applyBackgroundMode } from "../lib/image/backgroundAnalysis";
import type { ResizeImageToGridOptions } from "../lib/image/resizeImageToGrid";
import type { BeadColor, RgbColor } from "../types/bead";
import type { BeadPattern } from "../types/pattern";
import type {
  BackgroundAnalysis,
  GridCandidateKind,
  GridSample
} from "../types/processing";
import type { BackgroundMode, GeneratorSettings, ImageMode } from "../types/settings";

type AssertTrue<T extends true> = T;
type OmitsRemoveBackground = AssertTrue<
  "removeBackground" extends keyof ResizeImageToGridOptions ? false : true
>;

const omitsRemoveBackground: OmitsRemoveBackground = true;

const palette: BeadColor[] = [
  color("white", "W", "#FFFFFF", { r: 255, g: 255, b: 255 }),
  color("black", "K", "#000000", { r: 0, g: 0, b: 0 }),
  color("red", "R", "#F52337", { r: 245, g: 35, b: 55 }),
  color("red-near", "R2", "#F13D4A", { r: 241, g: 61, b: 74 }),
  color("red-dark", "R3", "#BC0028", { r: 188, g: 0, b: 40 }),
  color("yellow", "Y", "#FFC830", { r: 255, g: 200, b: 48 }),
  color("olive", "O", "#8D7A35", { r: 141, g: 122, b: 53 }),
  color("brown", "B", "#78524B", { r: 120, g: 82, b: 75 }),
  color("blue", "U", "#1557A8", { r: 21, g: 87, b: 168 }),
  color("light-gray", "G", "#CECDD5", { r: 206, g: 205, b: 213 }),
  color("mid-gray", "G2", "#949FA3", { r: 148, g: 159, b: 163 })
];

const settings: GeneratorSettings = {
  width: 5,
  height: 3,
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

describe("cartoon pattern pipeline", () => {
  test("repairs exterior antialias fragments after palette mapping", () => {
    const samples = grid(3, 3, () => ({
      candidates: [],
      confidence: 1,
      edgeCoverage: 0,
      backgroundCoverage: 1,
      isEmpty: true
    }));
    samples[2][0] = sample("outline", { r: 0, g: 0, b: 0 }, true);

    for (const x of [1, 2]) {
      samples[1][x] = {
        candidates: [
          candidate("color", { r: 255, g: 255, b: 255 }, 0.72, false),
          candidate("outline", { r: 0, g: 0, b: 0 }, 0.28, false)
        ],
        confidence: 0.5,
        edgeCoverage: 0.28,
        backgroundCoverage: 0,
        isEmpty: false
      };
    }

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 3, height: 3, backgroundMode: "empty" },
      palette
    );

    expect(result.cells[1].map((cell) => cell.colorId)).toEqual([
      "__empty__",
      "black",
      "black"
    ]);
  });

  test("trims an unsupported weak outline before palette mapping", () => {
    const samples = grid(3, 1, () => sample("background", { r: 255, g: 255, b: 255 }));
    samples[0][1] = {
      candidates: [
        candidate("outline", { r: 0, g: 0, b: 0 }, 0.2, false),
        candidate("background", { r: 255, g: 255, b: 255 }, 0.8, false)
      ],
      confidence: 0.2,
      edgeCoverage: 0.2,
      backgroundCoverage: 0.8,
      isEmpty: false
    };

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 3, height: 1 },
      palette
    );

    expect(result.cells[0][1].colorId).toBe("white");
  });

  test("preserves symmetric dark eye components", () => {
    const samples = grid(5, 3, () => sample("background", { r: 255, g: 255, b: 255 }));
    samples[1][1] = sample("outline", { r: 0, g: 0, b: 0 }, true);
    samples[1][3] = sample("outline", { r: 0, g: 0, b: 0 }, true);

    const result = generatePatternFromSamples(samples, settings, palette);
    const codes = result.cells.map((row) => row.map((cell) => cell.code));

    expect(codes).toEqual(codes.map((row) => [...row].reverse()));
    expect(result.cells[1][1].colorId).toBe("black");
    expect(result.cells[1][3].colorId).toBe("black");
  });

  test("keeps a yellow detail out of brown and olive palette colors", () => {
    const samples = grid(3, 3, () => sample("background", { r: 255, g: 255, b: 255 }));
    samples[1][1] = {
      ...sample("color", { r: 252, g: 205, b: 35 }, true),
      candidates: [
        candidate("color", { r: 252, g: 205, b: 35 }, 0.18, true),
        candidate("color", { r: 125, g: 84, b: 55 }, 0.06, false),
        candidate("outline", { r: 0, g: 0, b: 0 }, 0.05, false)
      ]
    };

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 3, height: 3 },
      palette
    );

    expect(result.cells[1][1].colorId).toBe("yellow");
    expect(result.palette.map((item) => item.id)).not.toContain("brown");
    expect(result.palette.map((item) => item.id)).not.toContain("olive");
  });

  test("preserves separate high-confidence regions of the same color", () => {
    const samples = grid(3, 3, () => sample("background", { r: 255, g: 255, b: 255 }));
    samples[0][0] = sample("color", { r: 20, g: 90, b: 170 }, true);
    samples[2][2] = sample("color", { r: 20, g: 90, b: 170 }, true);

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 3, height: 3 },
      palette
    );

    expect(result.cells[0][0].colorId).toBe("blue");
    expect(result.cells[2][2].colorId).toBe("blue");
    expect(result.colorCounts.blue).toBe(2);
  });

  test("does not reshape a protected dark component", () => {
    const samples = grid(3, 3, () => sample("background", { r: 255, g: 255, b: 255 }));

    for (const [x, y] of [[0, 0], [0, 1], [1, 1]] as const) {
      samples[y][x] = sample("outline", { r: 0, g: 0, b: 0 }, true);
    }

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 3, height: 3 },
      palette
    );
    const darkCoordinates = result.cells
      .flat()
      .filter((cell) => cell.colorId === "black")
      .map((cell) => `${cell.x},${cell.y}`);

    expect(darkCoordinates).toEqual(["0,0", "0,1", "1,1"]);
  });

  test("merges visually near red procurement colors", () => {
    const samples = grid(4, 1, (x) =>
      sample("color", x % 2 === 0 ? { r: 245, g: 35, b: 55 } : { r: 241, g: 61, b: 74 }, true)
    );

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 4, height: 1 },
      palette
    );
    const redIds = result.palette.filter((item) => item.id.startsWith("red")).map((item) => item.id);

    expect(redIds).toHaveLength(1);
  });

  test("merges sparse cartoon shades into their established main colors", () => {
    const samples = grid(8, 1, (x) => {
      if (x < 4) return sample("color", { r: 245, g: 35, b: 55 }, true);
      if (x === 4) return sample("color", { r: 188, g: 0, b: 40 }, true);
      if (x === 5) return sample("color", { r: 206, g: 205, b: 213 });
      return sample("background", { r: 255, g: 255, b: 255 }, true);
    });

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 8, height: 1, imageMode: "cartoon" },
      palette
    );

    expect(result.palette.map((item) => item.id)).not.toContain("red-dark");
    expect(result.palette.map((item) => item.id)).not.toContain("light-gray");
  });

  test("drops extremely sparse unprotected neutral antialias colors", () => {
    const samples = grid(20, 5, (x, y) =>
      x === 19 && y === 4
        ? sample("color", { r: 148, g: 159, b: 163 })
        : sample("background", { r: 255, g: 255, b: 255 }, true)
    );

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 20, height: 5, imageMode: "cartoon" },
      palette
    );

    expect(result.palette.map((item) => item.id)).not.toContain("mid-gray");
    expect(result.colorCounts.white).toBe(100);
  });

  test("excludes empty background cells from material totals", () => {
    const samples = grid(2, 2, () => sample("background", { r: 255, g: 255, b: 255 }));
    samples[0][0] = { ...samples[0][0], isEmpty: true };

    const result = generatePatternFromSamples(
      samples,
      { ...settings, width: 2, height: 2 },
      palette
    );

    expect(result.canvasCells).toBe(4);
    expect(result.emptyCells).toBe(1);
    expect(result.totalBeads).toBe(3);
    expect(Object.values(result.colorCounts).reduce((sum, count) => sum + count, 0)).toBe(3);
  });
});

describe("background mode parity", () => {
  test("does not expose a duplicate remove-background option", () => {
    expect(omitsRemoveBackground).toBe(true);
  });

  test.each(["cartoon", "photo"] as const)(
    "%s mode honors empty background cells",
    (imageMode) => {
      const analysis = sharedAnalysis();
      const prepared = applyBackgroundMode(
        modeSampleGrid(imageMode),
        analysis,
        "empty",
        { r: 21, g: 87, b: 168 }
      );
      const pattern = generatePatternFromSamples(
        prepared,
        {
          ...settings,
          width: 3,
          height: 2,
          imageMode,
          backgroundMode: "empty"
        },
        palette
      );

      expect(pattern.emptyCells).toBe(analysis.backgroundCells);
      expect(pattern.totalBeads + pattern.emptyCells).toBe(pattern.canvasCells);
    }
  );

  test.each([
    ["preserve", "mid-gray", false],
    ["empty", "__empty__", true],
    ["white-beads", "white", false],
    ["color", "blue", false]
  ] as const)(
    "%s mode produces the same masked cells for cartoon and photo samples",
    (backgroundMode, expectedColorId, expectedEmpty) => {
      const patterns = (["cartoon", "photo"] as const).map((imageMode) =>
        generateBackgroundPattern(imageMode, backgroundMode)
      );
      const backgroundCoordinates = [[0, 0], [1, 0], [0, 1]] as const;

      for (const pattern of patterns) {
        for (const [x, y] of backgroundCoordinates) {
          expect(pattern.cells[y][x].colorId).toBe(expectedColorId);
          expect(Boolean(pattern.cells[y][x].isEmpty)).toBe(expectedEmpty);
        }

        expect(pattern.emptyCells).toBe(backgroundMode === "empty" ? 3 : 0);
        expect(pattern.totalBeads + pattern.emptyCells).toBe(pattern.canvasCells);
      }
    }
  );

  test.each(["cartoon", "photo"] as const)(
    "%s cleanup restores every canonical fill from the selected palette",
    (imageMode) => {
      const pattern = generateCleanupRestorationPattern(imageMode);

      for (const [x, y] of [[0, 0], [9, 9]] as const) {
        expect(pattern.cells[y][x]).toMatchObject({
          colorId: "A1",
          code: "A1",
          hex: "#F13D4A"
        });
      }
      expect(pattern.palette.map((item) => item.id)).toEqual(["A1", "B1"]);
      expect(pattern.colorCounts).toEqual({ A1: 2, B1: 98 });
    }
  );

  test("does not restore a fourth low-score background candidate", () => {
    const noncanonical: GridSample = {
      candidates: [
        candidate("color", { r: 245, g: 35, b: 55 }, 1, true),
        candidate("color", { r: 21, g: 87, b: 168 }, 0.2, false),
        candidate("color", { r: 255, g: 200, b: 48 }, 0.1, false),
        candidate("background", { r: 241, g: 61, b: 74 }, 0.01, true)
      ],
      confidence: 1,
      edgeCoverage: 0,
      backgroundCoverage: 1,
      isEmpty: false
    };
    const noncanonicalPalette = [
      color("B1", "B1", "#1557A8", { r: 21, g: 87, b: 168 }),
      color("A1", "A1", "#F13D4A", { r: 241, g: 61, b: 74 }),
      color("A2", "A2", "#F52337", { r: 245, g: 35, b: 55 }),
      color("C1", "C1", "#FFC830", { r: 255, g: 200, b: 48 })
    ];
    const pattern = generatePatternFromSamples(
      [[noncanonical]],
      { ...settings, width: 1, height: 1, imageMode: "photo", maxColors: 4 },
      noncanonicalPalette
    );

    expect(pattern.cells[0][0]).toMatchObject({
      colorId: "A2",
      code: "A2",
      hex: "#F52337"
    });
  });

  test("preserves an empty sentinel even when it carries a background candidate", () => {
    const prepared = applyBackgroundMode(
      [[sample("color", { r: 21, g: 87, b: 168 })]],
      backgroundAnalysis(1, 1, [[0, 0]]),
      "color",
      { r: 241, g: 61, b: 74 }
    );
    prepared[0][0] = { ...prepared[0][0], isEmpty: true };
    const pattern = generatePatternFromSamples(
      prepared,
      { ...settings, width: 1, height: 1 },
      [
        color("B1", "B1", "#1557A8", { r: 21, g: 87, b: 168 }),
        color("A1", "A1", "#F13D4A", { r: 241, g: 61, b: 74 })
      ]
    );

    expect(pattern.cells[0][0]).toEqual({
      x: 0,
      y: 0,
      colorId: "__empty__",
      code: "",
      hex: "#FFFFFF",
      isEmpty: true
    });
  });

  test("pins white-beads cells to actual white instead of a dominant near-white", () => {
    const whitePalette = [
      color("near-white", "W2", "#F6F6F2", { r: 246, g: 246, b: 242 }),
      color("actual-white", "W1", "#FFFFFF", { r: 255, g: 255, b: 255 })
    ];
    const source = grid(10, 10, () => sample("color", { r: 246, g: 246, b: 242 }, true));
    const prepared = applyBackgroundMode(
      source,
      backgroundAnalysis(10, 10, [[0, 0]]),
      "white-beads",
      { r: 0, g: 0, b: 0 }
    );
    const pattern = generatePatternFromSamples(
      prepared,
      {
        ...settings,
        width: 10,
        height: 10,
        maxColors: 2,
        backgroundMode: "white-beads"
      },
      whitePalette
    );

    expect(pattern.cells[0][0]).toMatchObject({
      colorId: "actual-white",
      code: "W1",
      hex: "#FFFFFF"
    });
    expect(pattern.colorCounts).toEqual({ "actual-white": 100 });
  });

  test("keeps generated palette and CSV rows complete, unique, and stable", () => {
    const first = generateCleanupRestorationPattern("photo");
    const second = generateCleanupRestorationPattern("photo");
    const usedIds = Object.keys(first.colorCounts);
    const cellColorIds = first.cells
      .flat()
      .filter((cell) => !cell.isEmpty)
      .map((cell) => cell.colorId);
    const paletteIds = first.palette.map((item) => item.id);
    const csvRows = buildMaterialsCsv(first).split("\n").slice(1);

    expect(second).toEqual(first);
    expect(new Set(paletteIds).size).toBe(paletteIds.length);
    expect(new Set(paletteIds)).toEqual(new Set(cellColorIds));
    expect(new Set(paletteIds)).toEqual(new Set(usedIds));
    expect(csvRows).toHaveLength(usedIds.length);

    for (const color of first.palette) {
      const matchingRows = csvRows.filter((row) => row.startsWith(`${color.code},`));
      expect(matchingRows).toHaveLength(1);
      expect(matchingRows[0]).toContain(`,${first.colorCounts[color.id]}`);
    }
  });
});

function grid(
  width: number,
  height: number,
  makeSample: (x: number, y: number) => GridSample
): GridSample[][] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => makeSample(x, y))
  );
}

function sample(kind: GridCandidateKind, rgb: RgbColor, protectedColor = false): GridSample {
  return {
    candidates: [candidate(kind, rgb, 1, protectedColor)],
    confidence: protectedColor ? 1 : 0.9,
    edgeCoverage: kind === "outline" ? 1 : 0,
    backgroundCoverage: kind === "background" ? 1 : 0,
    isEmpty: false
  };
}

function candidate(
  kind: GridCandidateKind,
  rgb: RgbColor,
  coverage: number,
  protectedColor: boolean
) {
  return {
    kind,
    rgb,
    coverage,
    score: coverage,
    protected: protectedColor
  };
}

function color(id: string, code: string, hex: string, rgb: RgbColor): BeadColor {
  return { id, code, name: id, hex, rgb };
}

function sharedAnalysis(): BackgroundAnalysis {
  return {
    mask: [
      [true, true, false],
      [true, false, false]
    ],
    detectedColor: { r: 148, g: 159, b: 163 },
    confidence: 0.9,
    backgroundCells: 3,
    foregroundCells: 3
  };
}

function backgroundAnalysis(
  width: number,
  height: number,
  backgroundCoordinates: Array<[number, number]>
): BackgroundAnalysis {
  const mask = Array.from({ length: height }, () => Array(width).fill(false));

  for (const [x, y] of backgroundCoordinates) {
    mask[y][x] = true;
  }

  return {
    mask,
    detectedColor: { r: 245, g: 35, b: 55 },
    confidence: 1,
    backgroundCells: backgroundCoordinates.length,
    foregroundCells: width * height - backgroundCoordinates.length
  };
}

function generateCleanupRestorationPattern(imageMode: ImageMode): BeadPattern {
  const customPalette = [
    color("B1", "B1", "#1557A8", { r: 21, g: 87, b: 168 }),
    color("A1", "A1", "#F13D4A", { r: 241, g: 61, b: 74 })
  ];
  const source = grid(10, 10, () => sample("color", { r: 21, g: 87, b: 168 }, true));
  const prepared = applyBackgroundMode(
    source,
    backgroundAnalysis(10, 10, [[0, 0], [9, 9]]),
    "color",
    { r: 241, g: 61, b: 74 }
  );

  return generatePatternFromSamples(
    prepared,
    {
      ...settings,
      width: 10,
      height: 10,
      maxColors: 2,
      imageMode,
      backgroundMode: "color",
      backgroundColor: "#F13D4A",
      smallColorMergeCount: 3
    },
    customPalette
  );
}

function modeSampleGrid(imageMode: ImageMode): GridSample[][] {
  const backgroundKind = imageMode === "cartoon" ? "background" : "color";

  return [
    [
      sample(backgroundKind, { r: 148, g: 159, b: 163 }, true),
      sample(backgroundKind, { r: 148, g: 159, b: 163 }, true),
      sample("color", { r: 245, g: 35, b: 55 }, true)
    ],
    [
      sample(backgroundKind, { r: 148, g: 159, b: 163 }, true),
      sample("color", { r: 245, g: 35, b: 55 }, true),
      sample("outline", { r: 0, g: 0, b: 0 }, true)
    ]
  ];
}

function generateBackgroundPattern(imageMode: ImageMode, backgroundMode: BackgroundMode) {
  const prepared = applyBackgroundMode(
    modeSampleGrid(imageMode),
    sharedAnalysis(),
    backgroundMode,
    { r: 21, g: 87, b: 168 }
  );

  return generatePatternFromSamples(
    prepared,
    {
      ...settings,
      width: 3,
      height: 2,
      imageMode,
      backgroundMode,
      backgroundColor: "#1557a8"
    },
    palette
  );
}
