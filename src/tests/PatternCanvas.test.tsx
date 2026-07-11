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
    const onStrokeEnd = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("paint", onCellAction, pattern(), onStrokeEnd);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 0, 0));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 2));
      canvas.props.onPointerLeave(pointer(canvasNode, 4, 2));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 4));
    });

    const groupId = onCellAction.mock.calls[0][2];
    expect(groupId).toEqual(expect.any(Number));
    expect(onCellAction.mock.calls).toEqual([
      [[{ x: 0, y: 0 }], "paint", groupId],
      [[{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 2 }], "paint", groupId],
      [[{ x: 4, y: 3 }, { x: 4, y: 4 }], "paint", groupId]
    ]);
  });

  test("resets a stroke on pointer cancel", async () => {
    const onCellAction = vi.fn();
    const onStrokeEnd = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("erase", onCellAction, pattern(), onStrokeEnd);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 1, 1));
      canvas.props.onPointerCancel(pointer(canvasNode, 1, 1));
      canvas.props.onPointerMove(pointer(canvasNode, 3, 1));
    });

    const groupId = onCellAction.mock.calls[0][2];
    expect(onCellAction.mock.calls).toEqual([[[{ x: 1, y: 1 }], "erase", groupId]]);
    expect(onStrokeEnd).toHaveBeenCalledWith(groupId);
  });

  test.each(["magic", "pick"] as const)("keeps %s as a single-cell action", async (tool) => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode } = await renderCanvas(tool, onCellAction);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 1, 1));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 4));
    });

    expect(onCellAction.mock.calls).toEqual([[[{ x: 1, y: 1 }], tool, null]]);
  });

  test("keeps a picker gesture single-cell after the parent switches to paint", async () => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode, updateTool } = await renderCanvas("pick", onCellAction);
    let canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 1, 1));
      updateTool("paint");
    });
    canvas = renderer.root.findByType("canvas");
    await act(async () => canvas.props.onPointerMove(pointer(canvasNode, 4, 4)));

    expect(onCellAction.mock.calls).toEqual([[[{ x: 1, y: 1 }], "pick", null]]);
  });

  test("ignores secondary pointers and resets only when the initiating capture is lost", async () => {
    const onCellAction = vi.fn();
    const onStrokeEnd = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("paint", onCellAction, pattern(), onStrokeEnd);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 0, 0, 7));
      canvas.props.onPointerDown(pointer(canvasNode, 4, 4, 8));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 4, 8));
      canvas.props.onPointerUp(pointer(canvasNode, 4, 4, 8));
      canvas.props.onPointerMove(pointer(canvasNode, 2, 0, 7));
      canvas.props.onLostPointerCapture(pointer(canvasNode, 2, 0, 7));
      canvas.props.onPointerMove(pointer(canvasNode, 4, 0, 7));
    });

    const groupId = onCellAction.mock.calls[0][2];
    expect(onCellAction.mock.calls).toEqual([
      [[{ x: 0, y: 0 }], "paint", groupId],
      [[{ x: 1, y: 0 }, { x: 2, y: 0 }], "paint", groupId]
    ]);
    expect(onStrokeEnd).toHaveBeenCalledOnce();
    expect(onStrokeEnd).toHaveBeenCalledWith(groupId);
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
  nextPattern = pattern(),
  onStrokeEnd = vi.fn()
) {
  const canvasNode = {
    getContext: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 50 }),
    setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true), releasePointerCapture: vi.fn()
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      canvasElement(tool, nextPattern, onCellAction, onStrokeEnd),
      { createNodeMock: () => canvasNode }
    );
  });
  return {
    renderer,
    canvasNode,
    updateTool(nextTool: PatternTool) {
      renderer.update(canvasElement(nextTool, nextPattern, onCellAction, onStrokeEnd));
    }
  };
}

function canvasElement(
  tool: PatternTool,
  nextPattern: BeadPattern,
  onCellAction: ReturnType<typeof vi.fn>,
  onStrokeEnd: ReturnType<typeof vi.fn>
) {
  return <PatternCanvas
    pattern={nextPattern}
    showGrid
    showColorCode
    mode="grid"
    zoom={100}
    visibleColorId={null}
    activeTool={tool}
    onCellAction={onCellAction}
    onStrokeEnd={onStrokeEnd}
  />;
}

function pointer(currentTarget: object, x: number, y: number, pointerId = 7) {
  return {
    clientX: x * 10 + 1,
    clientY: y * 10 + 1,
    pointerId,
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
