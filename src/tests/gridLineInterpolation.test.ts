import { describe, expect, test } from "vitest";
import * as gridLine from "../lib/editor/interpolateGridLine";

describe("integer grid line interpolation", () => {
  test.each([
    ["single cell", [2, 3], [2, 3], [[2, 3]]],
    ["horizontal", [1, 2], [4, 2], [[1, 2], [2, 2], [3, 2], [4, 2]]],
    ["vertical", [3, 1], [3, 4], [[3, 1], [3, 2], [3, 3], [3, 4]]],
    ["diagonal", [0, 0], [3, 3], [[0, 0], [1, 1], [2, 2], [3, 3]]],
    ["shallow", [0, 0], [4, 2], [[0, 0], [1, 0], [2, 1], [3, 1], [4, 2]]],
    ["steep", [0, 0], [2, 4], [[0, 0], [0, 1], [1, 2], [1, 3], [2, 4]]],
    ["negative slope", [0, 4], [4, 2], [[0, 4], [1, 4], [2, 3], [3, 3], [4, 2]]],
    ["reverse", [4, 2], [0, 0], [[4, 2], [3, 1], [2, 1], [1, 0], [0, 0]]]
  ] as const)("returns every crossed cell for a %s stroke", (_name, start, end, expected) => {
    expect(gridLine.interpolateGridLine(
      { x: start[0], y: start[1] },
      { x: end[0], y: end[1] }
    ).map(({ x, y }) => [x, y])).toEqual(expected);
  });
});
