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
  test("renders an empty cell as one flat fill instead of a checker pattern", () => {
    const canvas = fakeCanvas();
    const next = pattern(1, 1);
    next.cells = [[{ x: 0, y: 0, colorId: "", code: "", hex: "", isEmpty: true }]];

    renderPatternToCanvas(canvas.element, next, {
      cellSize: 22,
      showGrid: false,
      showColorCode: false,
      showBoardLines: false,
      showBoardLabels: false
    });

    expect(canvas.context.fillRect).toHaveBeenCalledTimes(2);
    expect(canvas.context.fillRect).toHaveBeenNthCalledWith(2, 0, 0, 22, 22);
    expect(canvas.context.fillStyle).toBe("#f4f6f7");
  });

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

  test("chooses one measured font size that fits three-character codes at 11px", () => {
    const canvas = fakeCanvas();

    renderPatternToCanvas(canvas.element, pattern(300, 300), { ...options, cellSize: 11 });

    expect(canvas.context.measureText).toHaveBeenCalledWith("C20");
    expect(measuredWidth(canvas.context, "C20")).toBeLessThanOrEqual(9);
    expect(canvas.context.fillText).toHaveBeenCalledWith("C20", 5.5, 5.5);
  });

  test("actually renders the unchanged 58 x 58 PNG dimensions and guides without board labels", () => {
    const canvas = fakeCanvas();

    renderPatternToCanvas(canvas.element, pattern(58, 58), options);

    expect(canvas.widthAssignments).toEqual([1276]);
    expect(canvas.heightAssignments).toEqual([1276]);
    expect(canvas.context.fillText).toHaveBeenCalledWith("C20", 11, 11);
    expect(canvas.context.stroke).toHaveBeenCalledTimes(3);
    expect(vi.mocked(canvas.context.fillText).mock.calls.every(([label]) => label === "C20")).toBe(true);
  });

  test("does not reset unchanged backing dimensions on repeated renders", () => {
    const canvas = fakeCanvas();
    const nextPattern = pattern(58, 58);

    renderPatternToCanvas(canvas.element, nextPattern, options);
    renderPatternToCanvas(canvas.element, nextPattern, options);

    expect(canvas.widthAssignments).toEqual([1276]);
    expect(canvas.heightAssignments).toEqual([1276]);
  });
});

function pattern(width: number, height: number): BeadPattern {
  return {
    width,
    height,
    cells: [[{ x: 0, y: 0, colorId: "red", code: "C20", hex: "#ff0000" }]],
    palette: [{
      id: "red", code: "C20", name: "Red", hex: "#ff0000", rgb: { r: 255, g: 0, b: 0 }
    }],
    colorCounts: { red: 1 },
    canvasCells: width * height,
    emptyCells: width * height - 1,
    totalBeads: 1,
    board: {
      width: 29,
      height: 29,
      columns: Math.ceil(width / 29),
      rows: Math.ceil(height / 29),
      total: Math.ceil(width / 29) * Math.ceil(height / 29)
    }
  };
}

function fakeCanvas(input: { throwOnWidth?: boolean; context?: null } = {}) {
  let width = 300;
  let height = 150;
  const widthAssignments: number[] = [];
  const heightAssignments: number[] = [];
  const context = {
    clearRect: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(),
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    measureText: vi.fn((text: string) => {
      const fontSize = Number.parseFloat(context.font) || 7;
      const widthAtSevenPixels = text.length >= 3 ? 12.892578125 : 8;
      return { width: widthAtSevenPixels * fontSize / 7 };
    }),
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "start", textBaseline: "alphabetic"
  } as unknown as CanvasRenderingContext2D;
  const element = {
    getContext: vi.fn(() => input.context === null ? null : context),
    get width() { return width; },
    set width(value: number) {
      if (input.throwOnWidth) throw new Error("allocation failed");
      width = value;
      widthAssignments.push(value);
    },
    get height() { return height; },
    set height(value: number) { height = value; heightAssignments.push(value); }
  } as unknown as HTMLCanvasElement;

  return { element, context, widthAssignments, heightAssignments };
}

function measuredWidth(context: CanvasRenderingContext2D, text: string): number {
  return context.measureText(text).width;
}
