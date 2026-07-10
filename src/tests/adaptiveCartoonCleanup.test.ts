import { describe, expect, test } from "vitest";
import { cleanupCartoonPattern } from "../lib/beads/adaptiveCartoonCleanup";
import type { BeadColor } from "../types/bead";
import type { PatternCell } from "../types/pattern";
import type { GridSample } from "../types/processing";

const white: BeadColor = {
  id: "white",
  code: "W",
  name: "White",
  hex: "#FFFFFF",
  rgb: { r: 255, g: 255, b: 255 }
};

const gray: BeadColor = {
  id: "gray",
  code: "G",
  name: "Gray",
  hex: "#B8B8B8",
  rgb: { r: 184, g: 184, b: 184 }
};

const yellow: BeadColor = {
  id: "yellow",
  code: "Y",
  name: "Yellow",
  hex: "#FFD52A",
  rgb: { r: 255, g: 213, b: 42 }
};

function cell(x: number, y: number, color: BeadColor): PatternCell {
  return { x, y, colorId: color.id, code: color.code, hex: color.hex };
}

function sample(color: BeadColor, protectedCandidate: boolean, confidence = 0.25): GridSample {
  return {
    candidates: [
      {
        kind: "color",
        rgb: color.rgb,
        coverage: 1,
        score: 1,
        protected: protectedCandidate
      }
    ],
    confidence,
    edgeCoverage: 0,
    backgroundCoverage: color.id === "white" ? 1 : 0,
    isEmpty: false
  };
}

function gridWithCenter(centerColor: BeadColor): PatternCell[][] {
  return Array.from({ length: 3 }, (_, y) =>
    Array.from({ length: 3 }, (_, x) => cell(x, y, x === 1 && y === 1 ? centerColor : white))
  );
}

function samplesWithCenter(centerColor: BeadColor, protectedCandidate: boolean): GridSample[][] {
  return Array.from({ length: 3 }, (_, y) =>
    Array.from({ length: 3 }, (_, x) =>
      x === 1 && y === 1
        ? sample(centerColor, protectedCandidate, protectedCandidate ? 0.9 : 0.2)
        : sample(white, true, 1)
    )
  );
}

describe("cleanupCartoonPattern", () => {
  test("merges a low-confidence one-cell color into its dominant boundary color", () => {
    const cleaned = cleanupCartoonPattern(
      gridWithCenter(gray),
      samplesWithCenter(gray, false),
      [white, gray],
      { smallColorMergeCount: 0, isolatedCleanupCount: 0 }
    );

    expect(cleaned[1][1].colorId).toBe("white");
  });

  test("preserves a protected high-contrast one-cell accent", () => {
    const cleaned = cleanupCartoonPattern(
      gridWithCenter(yellow),
      samplesWithCenter(yellow, true),
      [white, yellow],
      { smallColorMergeCount: 0, isolatedCleanupCount: 0 }
    );

    expect(cleaned[1][1].colorId).toBe("yellow");
  });

  test("honors an explicit rare-color threshold over automatic protection", () => {
    const cleaned = cleanupCartoonPattern(
      gridWithCenter(yellow),
      samplesWithCenter(yellow, true),
      [white, yellow],
      { smallColorMergeCount: 2, isolatedCleanupCount: 0 }
    );

    expect(cleaned[1][1].colorId).toBe("white");
  });

  test("does not mutate the input cells", () => {
    const cells = gridWithCenter(gray);
    const original = structuredClone(cells);

    cleanupCartoonPattern(
      cells,
      samplesWithCenter(gray, false),
      [white, gray],
      { smallColorMergeCount: 0, isolatedCleanupCount: 0 }
    );

    expect(cells).toEqual(original);
  });
});
