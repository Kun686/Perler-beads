import { describe, expect, test, vi } from "vitest";
import { renderPatternToCanvas, type RenderPatternOptions } from "../lib/export/renderPatternCanvas";
import type { BeadPattern } from "../types/pattern";

const options: RenderPatternOptions = {
  cellSize: 22,
  showGrid: true,
  showColorCode: true,
  showBoardLines: true,
  showBoardLabels: false
};

describe("renderPatternToCanvas", () => {
  test("rejects over-budget direct options before canvas allocation", () => {
    const canvas = fakeCanvas();

    expect(() => renderPatternToCanvas(canvas.element, pattern(300, 300), options)).toThrow(/安全|safe/i);
    expect(canvas.widthAssignments).toEqual([]);
    expect(canvas.heightAssignments).toEqual([]);
  });

  test("reports allocation and context failures clearly", () => {
    const allocationFailure = fakeCanvas({ throwOnWidth: true });
    const contextFailure = fakeCanvas({ context: null });

    expect(() => renderPatternToCanvas(
      allocationFailure.element,
      pattern(58, 58),
      options
    )).toThrow(/Canvas.*(分配|allocate)/i);
    expect(() => renderPatternToCanvas(
      contextFailure.element,
      pattern(58, 58),
      options
    )).toThrow(/Canvas.*(渲染|context)/i);
  });

  test("renders readable color codes at the fitted 300 x 300 cell size", () => {
    const canvas = fakeCanvas();

    renderPatternToCanvas(canvas.element, pattern(300, 300), { ...options, cellSize: 11 });

    expect(canvas.context.fillText).toHaveBeenCalledWith("R1", 5.5, 5.5);
  });
});

function pattern(width: number, height: number): BeadPattern {
  return {
    width,
    height,
    cells: [[{ x: 0, y: 0, colorId: "red", code: "R1", hex: "#ff0000" }]],
    palette: [],
    colorCounts: { red: 1 },
    canvasCells: width * height,
    emptyCells: width * height - 1,
    totalBeads: 1,
    board: { width: 29, height: 29, columns: 1, rows: 1, total: 1 }
  };
}

function fakeCanvas(input: { throwOnWidth?: boolean; context?: null } = {}) {
  const widthAssignments: number[] = [];
  const heightAssignments: number[] = [];
  const context = {
    clearRect: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(),
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    measureText: vi.fn(() => ({ width: 10 })),
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "start", textBaseline: "alphabetic"
  } as unknown as CanvasRenderingContext2D;
  const element = {
    getContext: vi.fn(() => input.context === null ? null : context),
    set width(value: number) {
      if (input.throwOnWidth) throw new Error("allocation failed");
      widthAssignments.push(value);
    },
    set height(value: number) { heightAssignments.push(value); }
  } as unknown as HTMLCanvasElement;

  return { element, context, widthAssignments, heightAssignments };
}
