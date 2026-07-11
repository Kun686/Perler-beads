import { act } from "react";
import TestRenderer from "react-test-renderer";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PatternCanvas } from "../components/PatternCanvas";
import { renderPatternToCanvas } from "../lib/export/renderPatternCanvas";
import type { BeadPattern } from "../types/pattern";
import type { PatternTool } from "../types/tools";

vi.mock("../lib/export/renderPatternCanvas", () => ({ renderPatternToCanvas: vi.fn() }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => {
  vi.mocked(renderPatternToCanvas).mockClear();
  suppressRendererDeprecation();
});

describe("PatternCanvas pointer strokes", () => {
  test("paints every interpolated cell and continues after pointer leave", async () => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("paint", onCellAction);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 0, 0));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 2));
      canvas.props.onPointerLeave(pointer(canvasNode, 4, 2));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 4));
    });

    expect(onCellAction.mock.calls).toEqual([
      [0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [4, 3], [4, 4]
    ]);
  });

  test("resets a stroke on pointer cancel", async () => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("erase", onCellAction);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 1, 1));
      canvas.props.onPointerCancel(pointer(canvasNode, 1, 1));
      canvas.props.onPointerMove(pointer(canvasNode, 3, 1));
    });

    expect(onCellAction.mock.calls).toEqual([[1, 1]]);
  });

  test.each(["magic", "pick"] as const)("keeps %s as a single-cell action", async (tool) => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode } = await renderCanvas(tool, onCellAction);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 1, 1));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 4));
    });

    expect(onCellAction.mock.calls).toEqual([[1, 1]]);
  });

  test("bounds a 300 x 300 backing canvas without shrinking its CSS display size", async () => {
    const largePattern = pattern(300, 300);
    const { renderer, canvasNode } = await renderCanvas("paint", vi.fn(), largePattern);
    const canvas = renderer.root.findByType("canvas");

    expect(canvas.props.style).toEqual({ width: "7200px", height: "7200px" });
    expect(renderPatternToCanvas).toHaveBeenLastCalledWith(
      canvasNode,
      largePattern,
      expect.objectContaining({ cellSize: 11 })
    );
  });
});

async function renderCanvas(
  tool: PatternTool,
  onCellAction: ReturnType<typeof vi.fn>,
  nextPattern = pattern()
) {
  const canvasNode = {
    getContext: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 50 }),
    setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true), releasePointerCapture: vi.fn()
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <PatternCanvas
        pattern={nextPattern}
        showGrid
        showColorCode
        mode="grid"
        zoom={100}
        visibleColorId={null}
        activeTool={tool}
        onCellAction={onCellAction}
      />,
      { createNodeMock: () => canvasNode }
    );
  });
  return { renderer, canvasNode };
}

function pointer(currentTarget: object, x: number, y: number) {
  return {
    clientX: x * 10 + 1,
    clientY: y * 10 + 1,
    pointerId: 7,
    currentTarget,
    preventDefault: vi.fn()
  };
}

function pattern(width = 5, height = 5): BeadPattern {
  return {
    width, height, cells: [], palette: [], colorCounts: {},
    canvasCells: width * height, emptyCells: 0, totalBeads: 0,
    board: { width: 5, height: 5, columns: 1, rows: 1, total: 1 }
  };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}
