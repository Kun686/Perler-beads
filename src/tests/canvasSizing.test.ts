import { describe, expect, test } from "vitest";
import * as canvasSizing from "../lib/export/canvasSizing";

describe("canvas sizing", () => {
  test("keeps the preferred PNG cell size for a 58 x 58 pattern", () => {
    expect(canvasSizing.fitCanvasCellSize(58, 58, 22)).toBe(22);
  });

  test("fits a 300 x 300 pattern within both backing-canvas budgets", () => {
    const cellSize = canvasSizing.fitCanvasCellSize(300, 300, 22);
    const width = 300 * cellSize;
    const height = 300 * cellSize;

    expect(cellSize).toBe(11);
    expect(width).toBeLessThanOrEqual(canvasSizing.MAX_CANVAS_DIMENSION);
    expect(height).toBeLessThanOrEqual(canvasSizing.MAX_CANVAS_DIMENSION);
    expect(width * height).toBeLessThanOrEqual(canvasSizing.MAX_CANVAS_AREA);
  });

  test("uses the dimension budget for a narrow pattern", () => {
    expect(canvasSizing.fitCanvasCellSize(300, 1, 22)).toBe(13);
  });

  test("rejects dimensions that cannot fit even one pixel per cell", () => {
    expect(() => canvasSizing.fitCanvasCellSize(4097, 1, 1)).toThrow(/安全|safe/i);
  });
});
