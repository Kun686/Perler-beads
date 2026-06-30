import { describe, expect, test } from "vitest";
import { colorDistance } from "../lib/beads/colorDistance";

describe("colorDistance", () => {
  test("returns 0 for identical colors", () => {
    expect(
      colorDistance({ r: 12, g: 34, b: 56 }, { r: 12, g: 34, b: 56 })
    ).toBe(0);
  });

  test("black to white is farther than black to gray", () => {
    const black = { r: 0, g: 0, b: 0 };

    expect(colorDistance(black, { r: 255, g: 255, b: 255 })).toBeGreaterThan(
      colorDistance(black, { r: 128, g: 128, b: 128 })
    );
  });

  test("returns stable squared RGB distance", () => {
    expect(colorDistance({ r: 10, g: 20, b: 30 }, { r: 13, g: 24, b: 35 })).toBe(
      50
    );
  });
});
