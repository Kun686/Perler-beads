import { act, useState } from "react";
import TestRenderer from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PatternCanvas } from "../components/PatternCanvas";
import { paintPatternCells } from "../lib/beads/editPattern";
import {
  applyPatternEdit,
  createPatternHistory,
  finishPatternEditGroup,
  undoPatternEdit
} from "../lib/history/patternHistory";
import type { BeadColor } from "../types/bead";
import type { BeadPattern, PatternCell } from "../types/pattern";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("PatternCanvas maximum-size live editing", () => {
  beforeEach(() => {
    installAnimationFrameHarness();
    suppressRendererDeprecation();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("keeps a codes-on 300 x 300 long drag live with bounded canvas work", async () => {
    const baseline = largePattern();
    const canvas = countingCanvas();
    let latestHistory = createPatternHistory(baseline);
    let nextGroupId = 1;
    let renderer!: TestRenderer.ReactTestRenderer;

    function Harness() {
      const [history, setHistory] = useState(() => createPatternHistory(baseline));
      latestHistory = history;

      return <PatternCanvas
        pattern={history.present}
        showGrid
        showColorCode
        mode="grid"
        zoom={100}
        visibleColorId={null}
        activeTool="paint"
        onCellAction={(cells, _tool, groupId) => {
          setHistory((state) => applyPatternEdit(
            state,
            paintPatternCells(state.present, cells, blue),
            groupId
          ));
        }}
        onStrokeEnd={(groupId) => {
          setHistory((state) => finishPatternEditGroup(state, groupId));
        }}
        allocateStrokeGroupId={() => nextGroupId++}
        onRenderError={vi.fn()}
      />;
    }

    await act(async () => {
      renderer = TestRenderer.create(<Harness />, { createNodeMock: () => canvas.element });
    });

    const patternCanvas = renderer.root.findByType("canvas");
    const initialColorCodeDraws = canvas.counts.fillText;
    const initialStrokes = canvas.strokeStyles.length;

    await act(async () => {
      patternCanvas.props.onPointerDown(pointer(canvas.element, 0, 0));
      for (let x = 1; x <= 199; x += 1) {
        patternCanvas.props.onPointerMove(pointer(canvas.element, x, 0));
      }
    });
    await act(async () => flushAnimationFrame());

    expect(latestHistory.present.cells[0][199].colorId).toBe(blue.id);
    expect(latestHistory.activeGroupId).toBe(1);

    await act(async () => {
      for (let x = 200; x <= 250; x += 1) {
        patternCanvas.props.onPointerMove(pointer(canvas.element, x, 0));
      }
      patternCanvas.props.onPointerUp(pointer(canvas.element, 299, 0));
    });

    expect(latestHistory.present.cells[0][299].colorId).toBe(blue.id);
    expect(latestHistory.past).toHaveLength(1);
    expect(latestHistory.activeGroupId).toBeNull();
    expect(undoPatternEdit(latestHistory).present).toBe(baseline);

    expect(canvas.widthAssignments).toEqual([3300]);
    expect(canvas.heightAssignments).toEqual([3300]);
    expect(canvas.counts.clearRect).toBe(1);
    expect(canvas.counts.fillText - initialColorCodeDraws).toBe(300);
    const editStrokes = canvas.strokeStyles.slice(initialStrokes);
    expect(editStrokes).toContain("rgba(17, 24, 39, 0.22)");
    expect(editStrokes).toContain("#111827");
  }, 10_000);
});

const red: BeadColor = {
  id: "red", code: "R1", name: "Red", hex: "#ff0000", rgb: { r: 255, g: 0, b: 0 }
};

const blue: BeadColor = {
  id: "blue", code: "B1", name: "Blue", hex: "#0000ff", rgb: { r: 0, g: 0, b: 255 }
};

function largePattern(): BeadPattern {
  const cells = Array.from({ length: 300 }, (_, y) =>
    Array.from({ length: 300 }, (_, x): PatternCell => {
      const color = x === 0 && y === 1 ? blue : red;
      return { x, y, colorId: color.id, code: color.code, hex: color.hex };
    })
  );

  return {
    width: 300,
    height: 300,
    cells,
    palette: [red, blue],
    colorCounts: { red: 89_999, blue: 1 },
    canvasCells: 90_000,
    emptyCells: 0,
    totalBeads: 90_000,
    board: { width: 29, height: 29, columns: 11, rows: 11, total: 121 }
  };
}

function countingCanvas() {
  let width = 300;
  let height = 150;
  const widthAssignments: number[] = [];
  const heightAssignments: number[] = [];
  const strokeStyles: string[] = [];
  const counts = { clearRect: 0, fillRect: 0, fillText: 0, stroke: 0 };
  const context = {
    clearRect: () => { counts.clearRect += 1; },
    fillRect: () => { counts.fillRect += 1; },
    fillText: () => { counts.fillText += 1; },
    stroke: () => {
      counts.stroke += 1;
      strokeStyles.push(String(context.strokeStyle));
    },
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    measureText: (text: string) => ({ width: text.length * 4 }),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic"
  } as unknown as CanvasRenderingContext2D;
  const element = {
    get width() { return width; },
    set width(value: number) { width = value; widthAssignments.push(value); },
    get height() { return height; },
    set height(value: number) { height = value; heightAssignments.push(value); },
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }),
    setPointerCapture: () => undefined,
    hasPointerCapture: () => true,
    releasePointerCapture: () => undefined
  } as unknown as HTMLCanvasElement;

  return { element, widthAssignments, heightAssignments, strokeStyles, counts };
}

function pointer(currentTarget: HTMLCanvasElement, x: number, y: number) {
  return {
    clientX: x + 0.25,
    clientY: y + 0.25,
    pointerId: 19,
    currentTarget,
    preventDefault: vi.fn()
  };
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

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}
