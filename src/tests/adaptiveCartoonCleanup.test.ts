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

const black: BeadColor = {
  id: "black",
  code: "K",
  name: "Black",
  hex: "#000000",
  rgb: { r: 0, g: 0, b: 0 }
};

const red: BeadColor = {
  id: "red",
  code: "R",
  name: "Red",
  hex: "#E7002F",
  rgb: { r: 231, g: 0, b: 47 }
};

const darkRed: BeadColor = {
  id: "dark-red",
  code: "DR",
  name: "Dark red",
  hex: "#943630",
  rgb: { r: 148, g: 54, b: 48 }
};

const blue: BeadColor = {
  id: "blue",
  code: "B",
  name: "Blue",
  hex: "#176DAF",
  rgb: { r: 23, g: 109, b: 175 }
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

  test("merges a protected rare transition shade into a nearby established color", () => {
    const cells = Array.from({ length: 3 }, (_, y) =>
      Array.from({ length: 3 }, (_, x) => cell(x, y, x === 1 && y === 1 ? darkRed : red))
    );
    const samples = Array.from({ length: 3 }, (_, y) =>
      Array.from({ length: 3 }, (_, x) =>
        sample(x === 1 && y === 1 ? darkRed : red, true, 0.9)
      )
    );

    const cleaned = cleanupCartoonPattern(cells, samples, [red, darkRed], {
      smallColorMergeCount: 0,
      isolatedCleanupCount: 0
    });

    expect(cleaned[1][1].colorId).toBe("red");
  });

  test("prunes a low-coverage leaf from a compact outline component", () => {
    const cells = Array.from({ length: 5 }, (_, y) =>
      Array.from({ length: 5 }, (_, x) => cell(x, y, white))
    );
    const samples = Array.from({ length: 5 }, () =>
      Array.from({ length: 5 }, () => sample(white, true, 1))
    );

    for (const [x, y] of [[2, 1], [2, 2], [2, 3]] as const) {
      cells[y][x] = cell(x, y, black);
      samples[y][x] = outlineSample(0.9);
    }
    cells[2][3] = cell(3, 2, black);
    samples[2][3] = outlineSample(0.44);

    const cleaned = cleanupCartoonPattern(cells, samples, [white, black], {
      smallColorMergeCount: 0,
      isolatedCleanupCount: 0
    });

    expect(cleaned[2][3].colorId).toBe("white");
    expect(cleaned[1][2].colorId).toBe("black");
    expect(cleaned[2][2].colorId).toBe("black");
    expect(cleaned[3][2].colorId).toBe("black");
  });

  test("preserves both endpoints of a compact two-ended outline", () => {
    const cells = Array.from({ length: 5 }, (_, y) =>
      Array.from({ length: 5 }, (_, x) => cell(x, y, white))
    );
    const samples = Array.from({ length: 5 }, () =>
      Array.from({ length: 5 }, () => sample(white, true, 1))
    );

    for (const [x, y] of [[1, 1], [1, 2], [1, 3], [2, 3]] as const) {
      cells[y][x] = cell(x, y, black);
      samples[y][x] = outlineSample(0.44);
    }

    const cleaned = cleanupCartoonPattern(cells, samples, [white, black], {
      smallColorMergeCount: 0,
      isolatedCleanupCount: 0
    });

    expect(cleaned[1][1].colorId).toBe("black");
    expect(cleaned[3][2].colorId).toBe("black");
  });

  test("merges a high-confidence rare color when it only appears as scattered islands", () => {
    const cyan: BeadColor = {
      id: "cyan",
      code: "C",
      name: "Cyan",
      hex: "#1887A2",
      rgb: { r: 24, g: 135, b: 162 }
    };
    const cells = Array.from({ length: 60 }, (_, y) =>
      Array.from({ length: 60 }, (_, x) => cell(x, y, white))
    );
    const samples = Array.from({ length: 60 }, () =>
      Array.from({ length: 60 }, () => sample(white, true, 1))
    );

    for (let x = 1; x <= 6; x += 1) {
      cells[1][x] = cell(x, 1, blue);
      samples[1][x] = sample(blue, true, 1);
    }

    for (const [x, y] of [[8, 8], [20, 20], [31, 31], [45, 45], [52, 12]] as const) {
      cells[y][x] = cell(x, y, cyan);
      samples[y][x] = sample(cyan, false, 0.9);
    }

    const cleaned = cleanupCartoonPattern(cells, samples, [white, blue, cyan], {
      smallColorMergeCount: 0,
      isolatedCleanupCount: 0
    });

    expect(cleaned[8][8].colorId).toBe("white");
    expect(cleaned[20][20].colorId).toBe("white");
    expect(cleaned[31][31].colorId).toBe("white");
    expect(cleaned[45][45].colorId).toBe("white");
    expect(cleaned[12][52].colorId).toBe("white");
  });

  test("preserves repeated protected high-chroma accent cells", () => {
    const cells = Array.from({ length: 60 }, (_, y) =>
      Array.from({ length: 60 }, (_, x) => cell(x, y, white))
    );
    const samples = Array.from({ length: 60 }, () =>
      Array.from({ length: 60 }, () => sample(white, true, 1))
    );

    for (const [x, y] of [[8, 8], [20, 20], [31, 31]] as const) {
      cells[y][x] = cell(x, y, yellow);
      samples[y][x] = sample(yellow, true, 0.9);
    }

    const cleaned = cleanupCartoonPattern(cells, samples, [white, yellow], {
      smallColorMergeCount: 0,
      isolatedCleanupCount: 0
    });

    expect(cleaned[8][8].colorId).toBe("yellow");
    expect(cleaned[20][20].colorId).toBe("yellow");
    expect(cleaned[31][31].colorId).toBe("yellow");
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

function outlineSample(edgeCoverage: number): GridSample {
  return {
    candidates: [
      {
        kind: "outline",
        rgb: black.rgb,
        coverage: edgeCoverage,
        score: edgeCoverage,
        protected: edgeCoverage >= 0.4
      },
      {
        kind: "background",
        rgb: white.rgb,
        coverage: 1 - edgeCoverage,
        score: 1 - edgeCoverage,
        protected: false
      }
    ],
    confidence: 0.4,
    edgeCoverage,
    backgroundCoverage: 1 - edgeCoverage,
    isEmpty: false
  };
}
