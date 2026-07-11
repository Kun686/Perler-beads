import { useEffect, useRef, type PointerEvent } from "react";
import { renderPatternToCanvas } from "../lib/export/renderPatternCanvas";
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
  onCellAction: (x: number, y: number) => void;
};

export function PatternCanvas({
  pattern,
  showGrid,
  showColorCode,
  mode,
  zoom,
  visibleColorId,
  activeTool,
  onCellAction
}: PatternCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPointerDownRef = useRef(false);
  const previousCellRef = useRef<GridPoint | null>(null);
  const displayCellSize =
    mode === "overview"
      ? Math.max(4, Math.min(10, Math.floor(620 / Math.max(pattern.width, pattern.height))))
      : showColorCode
        ? 24
        : 14;
  const renderCellSize = fitCanvasCellSize(pattern.width, pattern.height, displayCellSize);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    renderPatternToCanvas(canvas, pattern, createPreviewRenderOptions({
      cellSize: renderCellSize,
      mode,
      showGrid,
      showColorCode,
      visibleColorId
    }));
  }, [mode, pattern, renderCellSize, showColorCode, showGrid, visibleColorId]);

  function runInitialCellAction(event: PointerEvent<HTMLCanvasElement>) {
    const cell = getCellFromPointer(event);

    if (!cell) {
      return;
    }

    previousCellRef.current = cell;
    onCellAction(cell.x, cell.y);
  }

  function runDragCellActions(event: PointerEvent<HTMLCanvasElement>) {
    const currentCell = getCellFromPointer(event);
    const previousCell = previousCellRef.current;

    if (!currentCell || !previousCell) {
      return;
    }

    if (currentCell.x === previousCell.x && currentCell.y === previousCell.y) {
      return;
    }

    const segment = interpolateGridLine(previousCell, currentCell);

    for (let index = 1; index < segment.length; index += 1) {
      onCellAction(segment[index].x, segment[index].y);
    }

    previousCellRef.current = currentCell;
  }

  function resetStroke(event: PointerEvent<HTMLCanvasElement>) {
    isPointerDownRef.current = false;
    previousCellRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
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
        event.preventDefault();
        isPointerDownRef.current = true;
        previousCellRef.current = null;
        event.currentTarget.setPointerCapture(event.pointerId);
        runInitialCellAction(event);
      }}
      onPointerMove={(event) => {
        if (!isPointerDownRef.current || (activeTool !== "paint" && activeTool !== "erase")) {
          return;
        }

        event.preventDefault();
        runDragCellActions(event);
      }}
      onPointerUp={resetStroke}
      onPointerCancel={resetStroke}
      onPointerLeave={() => undefined}
      aria-label={`${pattern.width} x ${pattern.height} 拼豆图纸`}
    />
  );
}
