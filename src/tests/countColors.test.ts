import { describe, expect, test } from "vitest";
import type { PatternCell } from "../types/pattern";
import { countColors } from "../lib/beads/countColors";

const cell = (colorId: string): PatternCell => ({
  x: 0,
  y: 0,
  colorId,
  code: colorId,
  hex: "#000000"
});

describe("countColors", () => {
  test("counts an empty pattern as no colors", () => {
    expect(countColors([])).toEqual({});
  });

  test("counts a single color pattern", () => {
    expect(countColors([[cell("A01"), cell("A01")], [cell("A01")]])).toEqual({
      A01: 3
    });
  });

  test("counts multiple colors", () => {
    expect(countColors([[cell("A01"), cell("A02")], [cell("A01")]])).toEqual({
      A01: 2,
      A02: 1
    });
  });

  test("skips erased cells", () => {
    expect(
      countColors([[cell("A01"), { ...cell("__empty__"), isEmpty: true }], [cell("A02")]])
    ).toEqual({
      A01: 1,
      A02: 1
    });
  });
});
