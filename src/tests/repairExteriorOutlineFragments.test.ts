import { describe, expect, test } from "vitest";
import { getPaletteById } from "../lib/beads/paletteRegistry";
import { repairExteriorOutlineFragments } from "../lib/beads/repairExteriorOutlineFragments";
import type { BeadColor } from "../types/bead";
import type { PatternCell } from "../types/pattern";
import type { GridSample } from "../types/processing";

const palette = getPaletteById("user-card-221").colors;
const black = requireColor("H7");
const white = requireColor("H9");
const red = requireColor("F5");

describe("repairExteriorOutlineFragments", () => {
  test("turns an exterior antialias fragment back into the outline color", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), emptyCell(2, 0)],
      [emptyCell(0, 1), colorCell(1, 1, white), colorCell(2, 1, white)],
      [colorCell(0, 2, black), emptyCell(1, 2), emptyCell(2, 2)]
    ];
    const samples = cells.map((row, y) =>
      row.map((cell, x) => {
        if (cell.isEmpty) return emptySample();
        return x === 0 && y === 2 ? outlineSample() : mixedOutlineSample(0.28);
      })
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1].map((cell) => cell.code)).toEqual(["", "H7", "H7"]);
  });

  test("does not invent an outline color when the pattern has no established outline", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), emptyCell(2, 0)],
      [emptyCell(0, 1), colorCell(1, 1, white), colorCell(2, 1, white)],
      [emptyCell(0, 2), emptyCell(1, 2), emptyCell(2, 2)]
    ];
    const samples = cells.map((row) =>
      row.map((cell) => (cell.isEmpty ? emptySample() : mixedOutlineSample(0.28)))
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1].map((cell) => cell.code)).toEqual(["", "H9", "H9"]);
  });

  test("preserves protected saturated color evidence at the exterior", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), emptyCell(2, 0)],
      [emptyCell(0, 1), colorCell(1, 1, red), colorCell(2, 1, red)],
      [colorCell(0, 2, black), emptyCell(1, 2), emptyCell(2, 2)]
    ];
    const samples = cells.map((row, y) =>
      row.map((cell, x) => {
        if (cell.isEmpty) return emptySample();
        if (x === 0 && y === 2) return outlineSample();
        return mixedOutlineSample(0.28, red, true);
      })
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1].map((cell) => cell.code)).toEqual(["", "F5", "F5"]);
  });

  test("includes the exact outline coverage and component ratio thresholds", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), emptyCell(2, 0), emptyCell(3, 0)],
      [
        colorCell(0, 1, white),
        colorCell(1, 1, white),
        colorCell(2, 1, white),
        colorCell(3, 1, white)
      ],
      [colorCell(0, 2, black), emptyCell(1, 2), emptyCell(2, 2), emptyCell(3, 2)]
    ];
    const samples = cells.map((row, y) =>
      row.map((cell, x) => {
        if (cell.isEmpty) return emptySample();
        if (x === 0 && y === 2) return outlineSample();
        return x < 3 ? mixedOutlineSample(0.18) : colorSample();
      })
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1].map((cell) => cell.code)).toEqual(["H7", "H7", "H7", "H9"]);
  });

  test("excludes outline evidence below the coverage threshold", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), emptyCell(2, 0)],
      [emptyCell(0, 1), colorCell(1, 1, white), colorCell(2, 1, white)],
      [colorCell(0, 2, black), emptyCell(1, 2), emptyCell(2, 2)]
    ];
    const samples = cells.map((row, y) =>
      row.map((cell, x) => {
        if (cell.isEmpty) return emptySample();
        return x === 0 && y === 2 ? outlineSample() : mixedOutlineSample(0.179);
      })
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1].map((cell) => cell.code)).toEqual(["", "H9", "H9"]);
  });

  test("does not change an enclosed light region", () => {
    const cells = Array.from({ length: 3 }, (_, y) =>
      Array.from({ length: 3 }, (_, x) =>
        x === 1 && y === 1 ? colorCell(x, y, white) : colorCell(x, y, black)
      )
    );
    const samples = cells.map((row, y) =>
      row.map((_cell, x) => (x === 1 && y === 1 ? mixedOutlineSample(0.3) : outlineSample()))
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired[1][1].code).toBe("H9");
  });

  test("does not outline an ordinary fill component with sparse edge evidence", () => {
    const cells = [
      [emptyCell(0, 0), emptyCell(1, 0), colorCell(2, 0, black)],
      [colorCell(0, 1, white), colorCell(1, 1, white), colorCell(2, 1, white)],
      [colorCell(0, 2, white), colorCell(1, 2, white), colorCell(2, 2, white)]
    ];
    const samples = cells.map((row, y) =>
      row.map((cell, x) => {
        if (cell.isEmpty) return emptySample();
        if (x === 2 && y === 0) return outlineSample();
        return x === 0 && y === 1 ? mixedOutlineSample(0.3) : colorSample();
      })
    );

    const repaired = repairExteriorOutlineFragments(cells, samples, palette);

    expect(repaired.slice(1).flat().every((cell) => cell.code === "H9")).toBe(true);
  });
});

function requireColor(code: string): BeadColor {
  const color = palette.find((candidate) => candidate.code === code);
  if (!color) throw new Error(`Missing test color ${code}`);
  return color;
}

function colorCell(x: number, y: number, color: BeadColor): PatternCell {
  return { x, y, colorId: color.id, code: color.code, hex: color.hex };
}

function emptyCell(x: number, y: number): PatternCell {
  return { x, y, colorId: "__empty__", code: "", hex: "#FFFFFF", isEmpty: true };
}

function mixedOutlineSample(
  edgeCoverage: number,
  color = white,
  protectedColor = false
): GridSample {
  return {
    candidates: [
      {
        kind: "color",
        rgb: color.rgb,
        coverage: 1 - edgeCoverage,
        score: 1 - edgeCoverage,
        protected: protectedColor
      },
      {
        kind: "outline",
        rgb: black.rgb,
        coverage: edgeCoverage,
        score: edgeCoverage * 0.25,
        protected: false
      }
    ],
    confidence: 0.5,
    edgeCoverage,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

function outlineSample(): GridSample {
  return {
    candidates: [
      {
        kind: "outline",
        rgb: black.rgb,
        coverage: 1,
        score: 1,
        protected: true
      }
    ],
    confidence: 1,
    edgeCoverage: 1,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

function colorSample(): GridSample {
  return {
    candidates: [
      {
        kind: "color",
        rgb: white.rgb,
        coverage: 1,
        score: 1,
        protected: true
      }
    ],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 0,
    isEmpty: false
  };
}

function emptySample(): GridSample {
  return {
    candidates: [],
    confidence: 1,
    edgeCoverage: 0,
    backgroundCoverage: 1,
    isEmpty: true
  };
}
