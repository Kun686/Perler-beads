import { StrictMode, act } from "react";
import TestRenderer from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PatternCanvas } from "../components/PatternCanvas";
import {
  renderPatternChangesToCanvas,
  renderPatternToCanvas
} from "../lib/export/renderPatternCanvas";
import type { BeadPattern } from "../types/pattern";
import type { PatternTool } from "../types/tools";
import { paintPatternCells } from "../lib/beads/editPattern";
import {
  applyPatternEdit,
  createPatternHistory,
  finishPatternEditGroup,
  undoPatternEdit
} from "../lib/history/patternHistory";

vi.mock("../lib/export/renderPatternCanvas", () => ({
  renderPatternToCanvas: vi.fn(),
  renderPatternChangesToCanvas: vi.fn()
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => {
  vi.mocked(renderPatternToCanvas).mockClear();
  vi.mocked(renderPatternChangesToCanvas).mockClear();
  installAnimationFrameHarness();
  suppressRendererDeprecation();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PatternCanvas pointer strokes", () => {
  test("passes grid color codes without board labels to the canvas renderer", async () => {
    const nextPattern = pattern();
    const { canvasNode } = await renderCanvas("paint", vi.fn(), nextPattern);

    expect(renderPatternToCanvas).toHaveBeenLastCalledWith(
      canvasNode,
      nextPattern,
      expect.objectContaining({
        showGrid: true,
        showColorCode: true,
        showBoardLines: true,
        showBoardLabels: false
      })
    );
  });

  test("reports a canvas render failure instead of escaping the React effect", async () => {
    const onRenderError = vi.fn();
    const canvasNode = { getContext: vi.fn() } as unknown as HTMLCanvasElement;
    const initialPattern = pattern();
    let renderer!: TestRenderer.ReactTestRenderer;
    vi.mocked(renderPatternToCanvas).mockImplementationOnce(() => {
      throw new Error("Canvas 渲染上下文创建失败，请重试。");
    });

    await act(async () => {
      renderer = TestRenderer.create(
        <PatternCanvas
          pattern={initialPattern}
          showGrid
          showColorCode
          mode="grid"
          zoom={100}
          visibleColorId={null}
          activeTool="paint"
          onCellAction={vi.fn()}
          onStrokeEnd={vi.fn()}
          allocateStrokeGroupId={() => 1}
          onRenderError={onRenderError}
        />,
        { createNodeMock: () => canvasNode }
      );
    });

    expect(onRenderError).toHaveBeenCalledWith("Canvas 渲染上下文创建失败，请重试。");

    await act(async () => {
      renderer.update(
        <PatternCanvas
          pattern={{ ...initialPattern }}
          showGrid
          showColorCode
          mode="grid"
          zoom={100}
          visibleColorId={null}
          activeTool="paint"
          onCellAction={vi.fn()}
          onStrokeEnd={vi.fn()}
          allocateStrokeGroupId={() => 1}
          onRenderError={onRenderError}
        />
      );
    });

    expect(onRenderError).toHaveBeenLastCalledWith(null);
  });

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
      flushAnimationFrame();
    });

    const groupId = onCellAction.mock.calls[0][2];
    expect(groupId).toEqual(expect.any(Number));
    expect(flattenActionCells(onCellAction)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 2 },
      { x: 4, y: 3 }, { x: 4, y: 4 }
    ]);
    expect(onCellAction.mock.calls.every(([, tool, nextGroupId]) =>
      tool === "paint" && nextGroupId === groupId
    )).toBe(true);
  });

  test.each(["paint", "erase"] as const)(
    "flushes the final %s segment from pointerup before closing the group",
    async (tool) => {
      const onCellAction = vi.fn();
      const onStrokeEnd = vi.fn();
      const { renderer, canvasNode } = await renderCanvas(
        tool, onCellAction, pattern(), onStrokeEnd
      );
      const canvas = renderer.root.findByType("canvas");

      await act(async () => {
        canvas.props.onPointerDown(pointer(canvasNode, 0, 0));
        canvas.props.onPointerMove(pointer(canvasNode, 2, 0));
        canvas.props.onPointerUp(pointer(canvasNode, 4, 0));
      });

      const groupId = onCellAction.mock.calls[0][2];
      expect(flattenActionCells(onCellAction)).toEqual([
        { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 },
        { x: 3, y: 0 }, { x: 4, y: 0 }
      ]);
      expect(onStrokeEnd).toHaveBeenCalledOnce();
      expect(onStrokeEnd).toHaveBeenCalledWith(groupId);
      expect(onCellAction.mock.invocationCallOrder.at(-1))
        .toBeLessThan(onStrokeEnd.mock.invocationCallOrder[0]);
    }
  );

  test("coalesces many pointer segments into one live frame update", async () => {
    const onCellAction = vi.fn();
    const { renderer, canvasNode } = await renderCanvas("paint", onCellAction);
    const canvas = renderer.root.findByType("canvas");

    await act(async () => {
      canvas.props.onPointerDown(pointer(canvasNode, 0, 0));
      for (let index = 0; index < 100; index += 1) {
        canvas.props.onPointerMove(pointer(canvasNode, index % 2 === 0 ? 4 : 0, 4));
      }
    });

    expect(onCellAction).toHaveBeenCalledOnce();

    await act(async () => flushAnimationFrame());

    expect(onCellAction).toHaveBeenCalledTimes(2);
    expect(onCellAction.mock.calls[1][0].length).toBeGreaterThan(100);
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

  test("finishes an active group with the latest callback only on teardown", async () => {
    const firstEnd = vi.fn();
    const latestEnd = vi.fn();
    const allocateStrokeGroupId = vi.fn(() => 73);
    const onCellAction = vi.fn();
    const { renderer, canvasNode, updateCallbacks } = await renderCanvas(
      "paint",
      onCellAction,
      pattern(),
      firstEnd,
      allocateStrokeGroupId,
      true
    );
    const canvas = renderer.root.findByType("canvas");

    await act(async () => canvas.props.onPointerDown(pointer(canvasNode, 0, 0)));
    await act(async () => updateCallbacks(latestEnd));

    expect(firstEnd).not.toHaveBeenCalled();
    expect(latestEnd).not.toHaveBeenCalled();
    await act(async () => renderer.unmount());

    expect(firstEnd).not.toHaveBeenCalled();
    expect(latestEnd).toHaveBeenCalledOnce();
    expect(latestEnd).toHaveBeenCalledWith(73);
  });

  test("keeps remounted strokes in separate groups and separate undo boundaries", async () => {
    let nextGroupId = 1;
    const allocateStrokeGroupId = () => nextGroupId++;
    let history = createPatternHistory(editablePattern());
    const groupIds: number[] = [];
    const onCellAction = (
      cells: ReadonlyArray<{ x: number; y: number }>,
      _tool: PatternTool,
      groupId: number | null
    ) => {
      expect(groupId).not.toBeNull();
      groupIds.push(groupId as number);
      history = applyPatternEdit(
        history,
        paintPatternCells(history.present, cells, blue),
        groupId
      );
    };
    const onStrokeEnd = (groupId: number) => {
      history = finishPatternEditGroup(history, groupId);
    };

    const first = await renderCanvas(
      "paint", vi.fn(onCellAction), history.present, vi.fn(onStrokeEnd), allocateStrokeGroupId
    );
    await act(async () => first.renderer.root.findByType("canvas").props.onPointerDown(
      pointer(first.canvasNode, 0, 0)
    ));
    await act(async () => first.renderer.unmount());
    const afterFirstStroke = history.present;

    const second = await renderCanvas(
      "paint", vi.fn(onCellAction), history.present, vi.fn(onStrokeEnd), allocateStrokeGroupId
    );
    const secondCanvas = second.renderer.root.findByType("canvas");
    await act(async () => {
      secondCanvas.props.onPointerDown(pointer(second.canvasNode, 4, 0));
      secondCanvas.props.onPointerUp(pointer(second.canvasNode, 4, 0));
    });

    expect(groupIds).toEqual([1, 2]);
    const undoSecond = undoPatternEdit(history);
    const undoFirst = undoPatternEdit(undoSecond);
    expect(undoSecond.present).toBe(afterFirstStroke);
    expect(undoFirst.present.totalBeads).toBe(0);
  });
});

async function renderCanvas(
  tool: PatternTool,
  onCellAction: ReturnType<typeof vi.fn>,
  nextPattern = pattern(),
  onStrokeEnd = vi.fn(),
  allocateStrokeGroupId = createGroupAllocator(),
  strictMode = false
) {
  const canvasNode = {
    getContext: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 50 }),
    setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true), releasePointerCapture: vi.fn()
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    const element = canvasElement(
      tool, nextPattern, onCellAction, onStrokeEnd, allocateStrokeGroupId
    );
    renderer = TestRenderer.create(
      strictMode ? <StrictMode>{element}</StrictMode> : element,
      { createNodeMock: () => canvasNode }
    );
  });
  return {
    renderer,
    canvasNode,
    updateTool(nextTool: PatternTool) {
      renderer.update(canvasElement(
        nextTool, nextPattern, onCellAction, onStrokeEnd, allocateStrokeGroupId
      ));
    },
    updateCallbacks(nextOnStrokeEnd: ReturnType<typeof vi.fn>) {
      const element = canvasElement(
        tool, nextPattern, onCellAction, nextOnStrokeEnd, allocateStrokeGroupId
      );
      renderer.update(strictMode ? <StrictMode>{element}</StrictMode> : element);
    }
  };
}

function canvasElement(
  tool: PatternTool,
  nextPattern: BeadPattern,
  onCellAction: ReturnType<typeof vi.fn>,
  onStrokeEnd: ReturnType<typeof vi.fn>,
  allocateStrokeGroupId: () => number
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
    allocateStrokeGroupId={allocateStrokeGroupId}
    onRenderError={vi.fn()}
  />;
}

function createGroupAllocator() {
  let nextGroupId = 1;
  return () => nextGroupId++;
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

const blue = {
  id: "blue", code: "B1", name: "Blue", hex: "#0000FF", rgb: { r: 0, g: 0, b: 255 }
};

function editablePattern(): BeadPattern {
  return {
    width: 2,
    height: 1,
    cells: [[
      { x: 0, y: 0, colorId: "__empty__", code: "", hex: "#FFFFFF", isEmpty: true },
      { x: 1, y: 0, colorId: "__empty__", code: "", hex: "#FFFFFF", isEmpty: true }
    ]],
    palette: [],
    colorCounts: {},
    canvasCells: 2,
    emptyCells: 2,
    totalBeads: 0,
    board: { width: 2, height: 1, columns: 1, rows: 1, total: 1 }
  };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}

function flattenActionCells(onCellAction: ReturnType<typeof vi.fn>) {
  return onCellAction.mock.calls.flatMap(([cells]) => cells);
}

let animationFrames = new Map<number, FrameRequestCallback>();
let nextAnimationFrameId = 1;

function installAnimationFrameHarness(): void {
  animationFrames = new Map();
  nextAnimationFrameId = 1;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const frameId = nextAnimationFrameId++;
    animationFrames.set(frameId, callback);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (frameId: number) => {
    animationFrames.delete(frameId);
  });
}

function flushAnimationFrame(): void {
  const frame = animationFrames.entries().next().value as
    | [number, FrameRequestCallback]
    | undefined;

  if (!frame) {
    return;
  }

  animationFrames.delete(frame[0]);
  frame[1](performance.now());
}
