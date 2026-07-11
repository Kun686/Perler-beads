import { describe, expect, test } from "vitest";
import { selectPatternPalette } from "../lib/beads/selectPatternPalette";
import { applyBackgroundMode } from "../lib/image/backgroundAnalysis";
import type { BeadColor, RgbColor } from "../types/bead";
import type { BackgroundAnalysis, GridSample } from "../types/processing";

const palette: BeadColor[] = [
  color("C1", "C1", "#FFC830", { r: 255, g: 200, b: 48 }),
  color("A2", "A2", "#F52337", { r: 245, g: 35, b: 55 }),
  color("A1", "A1", "#F13D4A", { r: 241, g: 61, b: 74 }),
  color("B1", "B1", "#1557A8", { r: 21, g: 87, b: 168 })
];

describe("selectPatternPalette", () => {
  test("pins a one-cell filled background to its exact purchasing color", () => {
    const samples = applyBackgroundMode(
      grid(10, 10, () => sample({ r: 245, g: 35, b: 55 }, true)),
      analysis(10, 10, [[0, 0]]),
      "color",
      { r: 241, g: 61, b: 74 }
    );

    expect(selectPatternPalette(samples, 4, palette, "cartoon").map((item) => item.id))
      .toEqual(["A1"]);
  });

  test("reserves one maxColors slot for a low-weight exact background deterministically", () => {
    const source = grid(10, 10, (x, y) => {
      const index = y * 10 + x;
      if (index < 60) return sample({ r: 245, g: 35, b: 55 }, true);
      if (index < 85) return sample({ r: 21, g: 87, b: 168 });
      return sample({ r: 255, g: 200, b: 48 });
    });
    const samples = applyBackgroundMode(
      source,
      analysis(10, 10, [[9, 9]]),
      "color",
      { r: 241, g: 61, b: 74 }
    );
    const first = selectPatternPalette(samples, 2, palette, "cartoon");
    const second = selectPatternPalette(samples, 2, palette, "cartoon");

    expect(first.map((item) => item.id)).toEqual(["A1", "B1"]);
    expect(first).toHaveLength(2);
    expect(second).toEqual(first);
  });

  test("does not pin an ordinary protected cartoon detail", () => {
    const samples = grid(10, 10, (x, y) =>
      x === 0 && y === 0
        ? sample({ r: 241, g: 61, b: 74 }, true)
        : sample({ r: 245, g: 35, b: 55 }, true)
    );

    expect(selectPatternPalette(samples, 4, palette, "cartoon").map((item) => item.id))
      .toEqual(["A2"]);
  });

  test("aggregates ordinary and canonical evidence for the same palette ID once", () => {
    const exact = canonicalFilledSample({ r: 241, g: 61, b: 74 });
    const ordinary = sample({ r: 241, g: 61, b: 74 }, true);

    expect(selectPatternPalette([[exact, ordinary]], 4, palette, "cartoon").map(
      (item) => item.id
    )).toEqual(["A1"]);
  });

  test("fails when distinct mandatory exact colors exceed maxColors", () => {
    const samples = [[
      canonicalFilledSample({ r: 241, g: 61, b: 74 }),
      canonicalFilledSample({ r: 21, g: 87, b: 168 })
    ]];

    expect(() => selectPatternPalette(samples, 1, palette, "cartoon")).toThrow(
      "Mandatory filled-background colors (2) exceed maxColors limit (1)."
    );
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

function sample(rgb: RgbColor, protectedColor = false): GridSample {
  return {
    candidates: [
      {
        kind: "color",
        rgb,
        coverage: 1,
        score: 1,
        protected: protectedColor
      }
    ],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

function canonicalFilledSample(rgb: RgbColor): GridSample {
  return applyBackgroundMode(
    [[sample({ r: 0, g: 0, b: 0 })]],
    analysis(1, 1, [[0, 0]]),
    "color",
    rgb
  )[0][0];
}

function analysis(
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

function color(id: string, code: string, hex: string, rgb: RgbColor): BeadColor {
  return { id, code, name: id, hex, rgb };
}
