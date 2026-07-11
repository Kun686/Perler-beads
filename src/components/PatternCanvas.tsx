import { useEffect, useRef, type PointerEvent } from "react";
import {
  renderPatternChangesToCanvas,
  renderPatternToCanvas
} from "../lib/export/renderPatternCanvas";
import { createPreviewRenderOptions } from "../lib/export/patternRenderPresets";
import { fitCanvasCellSize } from "../lib/export/canvasSizing";
import {
  interpolateGridLine,
  type GridPoint
} from "../lib/editor/interpolateGridLine";
import type { BeadPattern } from "../types/pattern";
import type { PatternTool } from "../types/tools";

type PatternCanvasProps = {
  pattern: BeadPattern;
  showGrid: boolean;
  showColorCode: boolean;
  mode: "overview" | "grid";
  zoom: number;
  visibleColorId: string | null;
  activeTool: PatternTool;
  onCellAction: (
    cells: readonly GridPoint[],
    tool: PatternTool,
    groupId: number | null
  ) => void;
  onStrokeEnd: (groupId: number) => void;
  allocateStrokeGroupId: () => number;
  onRenderError: (message: string | null) => void;
};

type ActivePointer = {
  pointerId: number;
  tool: PatternTool;
  groupId: number | null;
};

type RenderSnapshot = {
  pattern: BeadPattern;
  key: string;
};

export function PatternCanvas({
  pattern,
  showGrid,
  showColorCode,
  mode,
  zoom,
  visibleColorId,
  activeTool,
  onCellAction,
  onStrokeEnd,
  allocateStrokeGroupId,
  onRenderError
}: PatternCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerRef = useRef<ActivePointer | null>(null);
  const previousCellRef = useRef<GridPoint | null>(null);
  const pendingCellsRef = useRef<GridPoint[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const renderSnapshotRef = useRef<RenderSnapshot | null>(null);
  const onCellActionRef = useRef(onCellAction);
  onCellActionRef.current = onCellAction;
  const onStrokeEndRef = useRef(onStrokeEnd);
  onStrokeEndRef.current = onStrokeEnd;
  const onRenderErrorRef = useRef(onRenderError);
  onRenderErrorRef.current = onRenderError;
  const displayCellSize =
    mode === "overview"
      ? Math.max(4, Math.min(10, Math.floor(620 / Math.max(pattern.width, pattern.height))))
      : showColorCode
        ? 24
        : 14;
  const renderCellSize = fitCanvasCellSize(pattern.width, pattern.height, displayCellSize);

  useEffect(() => {
    return () => {
      const activePointer = activePointerRef.current;

      if (activePointer) {
        flushPendingCellActions(activePointer);
      } else {
        cancelPendingFrame();
        pendingCellsRef.current = [];
      }

      activePointerRef.current = null;
      previousCellRef.current = null;

      if (activePointer && activePointer.groupId !== null) {
        onStrokeEndRef.current(activePointer.groupId);
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const options = createPreviewRenderOptions({
      cellSize: renderCellSize,
      mode,
      showGrid,
      showColorCode,
      visibleColorId
    });
    const renderKey = [
      options.cellSize,
      options.showGrid,
      options.showColorCode,
      options.showBoardLines,
      options.showBoardLabels ?? true,
      options.visibleColorId ?? ""
    ].join("|");
    const previous = renderSnapshotRef.current;

    try {
      if (previous && previous.key === renderKey) {
        renderPatternChangesToCanvas(canvas, previous.pattern, pattern, options);
      } else {
        renderPatternToCanvas(canvas, pattern, options);
      }

      renderSnapshotRef.current = { pattern, key: renderKey };
      onRenderErrorRef.current(null);
    } catch (error) {
      renderSnapshotRef.current = null;
      onRenderErrorRef.current(
        error instanceof Error ? error.message : "图纸预览渲染失败，请重试。"
      );
    }
  }, [mode, pattern, renderCellSize, showColorCode, showGrid, visibleColorId]);

  function runInitialCellAction(
    event: PointerEvent<HTMLCanvasElement>,
    activePointer: ActivePointer
  ) {
    const cell = getCellFromPointer(event);

    if (!cell) {
      return;
    }

    previousCellRef.current = cell;
    onCellActionRef.current([cell], activePointer.tool, activePointer.groupId);
  }

  function runDragCellActions(
    event: PointerEvent<HTMLCanvasElement>,
    activePointer: ActivePointer
  ) {
    const currentCell = getCellFromPointer(event);
    const previousCell = previousCellRef.current;

    if (!currentCell || !previousCell) {
      return;
    }

    if (currentCell.x === previousCell.x && currentCell.y === previousCell.y) {
      return;
    }

    const segment = interpolateGridLine(previousCell, currentCell);

    queueCellActions(segment.slice(1), activePointer);
    previousCellRef.current = currentCell;
  }

  function queueCellActions(cells: readonly GridPoint[], activePointer: ActivePointer) {
    pendingCellsRef.current.push(...cells);

    if (animationFrameRef.current !== null) {
      return;
    }

    animationFrameRef.current = requestAnimationFrame(() => {
      animationFrameRef.current = null;
      const currentPointer = activePointerRef.current;

      if (currentPointer === activePointer) {
        flushPendingCellActions(activePointer);
      }
    });
  }

  function flushPendingCellActions(activePointer: ActivePointer) {
    cancelPendingFrame();
    const cells = pendingCellsRef.current;
    pendingCellsRef.current = [];

    if (cells.length > 0) {
      onCellActionRef.current(cells, activePointer.tool, activePointer.groupId);
    }
  }

  function cancelPendingFrame() {
    if (animationFrameRef.current === null) {
      return;
    }

    cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = null;
  }

  function resetStroke(
    event: PointerEvent<HTMLCanvasElement>,
    releaseCapture: boolean,
    includeReleaseCoordinate: boolean
  ) {
    const activePointer = activePointerRef.current;

    if (!activePointer || activePointer.pointerId !== event.pointerId) {
      return;
    }

    if (
      includeReleaseCoordinate &&
      (activePointer.tool === "paint" || activePointer.tool === "erase")
    ) {
      event.preventDefault();
      runDragCellActions(event, activePointer);
    }

    flushPendingCellActions(activePointer);
    activePointerRef.current = null;
    previousCellRef.current = null;

    if (activePointer.groupId !== null) {
      onStrokeEndRef.current(activePointer.groupId);
    }

    if (releaseCapture && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function getCellFromPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;

    if (!canvas) {
      return null;
    }

    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * pattern.width);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * pattern.height);

    if (x < 0 || x >= pattern.width || y < 0 || y >= pattern.height) {
      return null;
    }

    return { x, y };
  }

  return (
    <canvas
      ref={canvasRef}
      className={`pattern-canvas tool-${activeTool}`}
      style={{
        width: `${pattern.width * displayCellSize * (zoom / 100)}px`,
        height: `${pattern.height * displayCellSize * (zoom / 100)}px`
      }}
      onPointerDown={(event) => {
        if (activePointerRef.current) {
          return;
        }

        event.preventDefault();
        const groupId = activeTool === "paint" || activeTool === "erase"
          ? allocateStrokeGroupId()
          : null;
        const activePointer = { pointerId: event.pointerId, tool: activeTool, groupId };

        cancelPendingFrame();
        pendingCellsRef.current = [];
        activePointerRef.current = activePointer;
        previousCellRef.current = null;
        event.currentTarget.setPointerCapture(event.pointerId);
        runInitialCellAction(event, activePointer);
      }}
      onPointerMove={(event) => {
        const activePointer = activePointerRef.current;

        if (
          !activePointer ||
          activePointer.pointerId !== event.pointerId ||
          (activePointer.tool !== "paint" && activePointer.tool !== "erase")
        ) {
          return;
        }

        event.preventDefault();
        runDragCellActions(event, activePointer);
      }}
      onPointerUp={(event) => resetStroke(event, true, true)}
      onPointerCancel={(event) => resetStroke(event, true, false)}
      onLostPointerCapture={(event) => resetStroke(event, false, false)}
      onPointerLeave={() => undefined}
      aria-label={`${pattern.width} x ${pattern.height} 拼豆图纸`}
    />
  );
}
