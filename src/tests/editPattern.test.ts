import { describe, expect, test } from "vitest";
import type { BeadColor } from "../types/bead";
import type { BeadPattern, PatternCell } from "../types/pattern";
import {
  EMPTY_CELL_COLOR_ID,
  erasePatternCells,
  erasePatternCell,
  floodErasePatternColor,
  mirrorPatternHorizontally,
  paintPatternCells,
  paintPatternCell,
  replacePatternColor
} from "../lib/beads/editPattern";

const red: BeadColor = {
  id: "red",
  code: "R1",
  name: "Red",
  hex: "#FF0000",
  rgb: { r: 255, g: 0, b: 0 }
};

const blue: BeadColor = {
  id: "blue",
  code: "B1",
  name: "Blue",
  hex: "#0000FF",
  rgb: { r: 0, g: 0, b: 255 }
};

const green: BeadColor = {
  id: "green",
  code: "G1",
  name: "Green",
  hex: "#00FF00",
  rgb: { r: 0, g: 255, b: 0 }
};

function patternFromRows(rows: BeadColor[][]): BeadPattern {
  const cells = rows.map((row, y) =>
    row.map(
      (color, x): PatternCell => ({
        x,
        y,
        colorId: color.id,
        code: color.code,
        hex: color.hex
      })
    )
  );

  return {
    width: rows[0]?.length ?? 0,
    height: rows.length,
    cells,
    palette: [red, blue, green],
    colorCounts: countCells(cells),
    canvasCells: rows.length * (rows[0]?.length ?? 0),
    emptyCells: 0,
    totalBeads: rows.length * (rows[0]?.length ?? 0),
    board: {
      width: 29,
      height: 29,
      columns: 1,
      rows: 1,
      total: 1
    }
  };
}

function countCells(cells: PatternCell[][]): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const row of cells) {
    for (const cell of row) {
      counts[cell.colorId] = (counts[cell.colorId] ?? 0) + 1;
    }
  }

  return counts;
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

describe("editPattern", () => {
  test("replaces one color with another and merges counts", () => {
    const pattern = patternFromRows([
      [red, blue],
      [red, green]
    ]);

    const next = replacePatternColor(pattern, red.id, blue);

    expect(next.colorCounts).toEqual({ blue: 3, green: 1 });
    expect(next.cells[0][0]).toMatchObject({ colorId: "blue", code: "B1", hex: "#0000FF" });
    expect(next.totalBeads).toBe(4);
  });

  test("paints and erases a single cell", () => {
    const pattern = patternFromRows([[red, blue]]);
    const painted = paintPatternCell(pattern, 0, 0, green);
    const erased = erasePatternCell(painted, 1, 0);

    expect(painted.colorCounts).toEqual({ green: 1, blue: 1 });
    expect(erased.cells[0][1].colorId).toBe(EMPTY_CELL_COLOR_ID);
    expect(erased.colorCounts).toEqual({ green: 1 });
    expect(erased.totalBeads).toBe(1);
  });

  test("flood erases only connected same-color cells", () => {
    const pattern = patternFromRows([
      [red, red, blue],
      [blue, blue, blue],
      [blue, red, blue]
    ]);

    const next = floodErasePatternColor(pattern, 0, 0);

    expect(next.colorCounts).toEqual({ red: 1, blue: 6 });
    expect(next.cells[0][0].colorId).toBe(EMPTY_CELL_COLOR_ID);
    expect(next.cells[0][1].colorId).toBe(EMPTY_CELL_COLOR_ID);
    expect(next.cells[2][1].colorId).toBe("red");
  });

  test("flood erases a uniform 300 x 300 region without shifting a queue", () => {
    const largePattern = patternFromRows(
      Array.from({ length: 300 }, () => Array.from({ length: 300 }, () => red))
    );
    const { result: next, shiftCount } = countArrayShifts(() =>
      floodErasePatternColor(largePattern, 150, 150)
    );

    expect(shiftCount).toBe(0);
    expect(next.totalBeads).toBe(0);
    expect(next.emptyCells).toBe(90_000);
    expect(next.colorCounts).toEqual({});
    expect(next.cells[0][0].colorId).toBe(EMPTY_CELL_COLOR_ID);
    expect(next.cells[299][299].colorId).toBe(EMPTY_CELL_COLOR_ID);
  }, 10_000);

  test("mirrors the pattern horizontally and updates cell coordinates", () => {
    const pattern = patternFromRows([
      [red, blue, green],
      [green, red, blue]
    ]);

    const next = mirrorPatternHorizontally(pattern);

    expect(next.cells.map((row) => row.map((cell) => cell.colorId))).toEqual([
      ["green", "blue", "red"],
      ["blue", "red", "green"]
    ]);
    expect(next.cells[0].map((cell) => cell.x)).toEqual([0, 1, 2]);
    expect(next.colorCounts).toEqual(pattern.colorCounts);
  });

  test("batch paints unique cells while cloning only touched rows", () => {
    const pattern = patternFromRows([
      [red, red, red],
      [blue, blue, blue],
      [green, green, green]
    ]);
    const next = paintPatternCells(pattern, [
      { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 2 }
    ], blue);

    expect(next.cells).not.toBe(pattern.cells);
    expect(next.cells[0]).not.toBe(pattern.cells[0]);
    expect(next.cells[1]).toBe(pattern.cells[1]);
    expect(next.cells[2]).not.toBe(pattern.cells[2]);
    expect(next.cells[0][1]).toBe(pattern.cells[0][1]);
    expect(next.colorCounts).toEqual({ red: 1, blue: 6, green: 2 });
    expect(next.totalBeads).toBe(9);
  });

  test("batch erase updates counts without rebuilding untouched rows", () => {
    const pattern = patternFromRows([
      [red, blue],
      [green, red]
    ]);
    const next = erasePatternCells(pattern, [{ x: 0, y: 0 }, { x: 1, y: 0 }]);

    expect(next.cells[0]).not.toBe(pattern.cells[0]);
    expect(next.cells[1]).toBe(pattern.cells[1]);
    expect(next.colorCounts).toEqual({ red: 1, green: 1 });
    expect(next.totalBeads).toBe(2);
    expect(next.emptyCells).toBe(2);
  });

  test("batch paint adds a color absent from the palette and updates all totals", () => {
    const emptied = erasePatternCells(patternFromRows([[red]]), [{ x: 0, y: 0 }]);

    const next = paintPatternCells(emptied, [{ x: 0, y: 0 }], blue);

    expect(next.palette.map((color) => color.id)).toEqual(["blue"]);
    expect(next.colorCounts).toEqual({ blue: 1 });
    expect(next.totalBeads).toBe(1);
    expect(next.emptyCells).toBe(0);
  });

  test("batch erase removes the final color occurrence and updates all totals", () => {
    const pattern = patternFromRows([[red, blue]]);

    const next = erasePatternCells(pattern, [{ x: 0, y: 0 }]);

    expect(next.palette.map((color) => color.id)).toEqual(["blue"]);
    expect(next.colorCounts).toEqual({ blue: 1 });
    expect(next.totalBeads).toBe(1);
    expect(next.emptyCells).toBe(1);
  });
});
