import { useEffect, useRef, type PointerEvent } from "react";
import { renderPatternToCanvas } from "../lib/export/renderPatternCanvas";
import { createPreviewRenderOptions } from "../lib/export/patternRenderPresets";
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
  const lastCellKeyRef = useRef<string | null>(null);
  const cellSize =
    mode === "overview"
      ? Math.max(4, Math.min(10, Math.floor(620 / Math.max(pattern.width, pattern.height))))
      : showColorCode
        ? 24
        : 14;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    renderPatternToCanvas(canvas, pattern, createPreviewRenderOptions({
      cellSize,
      mode,
      showGrid,
      showColorCode,
      visibleColorId
    }));
  }, [cellSize, mode, pattern, showColorCode, showGrid, visibleColorId]);

  function runCellAction(event: PointerEvent<HTMLCanvasElement>, allowDrag: boolean) {
    const cell = getCellFromPointer(event);

    if (!cell) {
      return;
    }

    const key = `${cell.x},${cell.y}`;

    if (allowDrag && lastCellKeyRef.current === key) {
      return;
    }

    lastCellKeyRef.current = key;
    onCellAction(cell.x, cell.y);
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
        width: `${pattern.width * cellSize * (zoom / 100)}px`,
        height: `${pattern.height * cellSize * (zoom / 100)}px`
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        isPointerDownRef.current = true;
        lastCellKeyRef.current = null;
        event.currentTarget.setPointerCapture(event.pointerId);
        runCellAction(event, false);
      }}
      onPointerMove={(event) => {
        if (!isPointerDownRef.current || (activeTool !== "paint" && activeTool !== "erase")) {
          return;
        }

        event.preventDefault();
        runCellAction(event, true);
      }}
      onPointerUp={(event) => {
        isPointerDownRef.current = false;
        lastCellKeyRef.current = null;

        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }}
      onPointerLeave={() => {
        isPointerDownRef.current = false;
        lastCellKeyRef.current = null;
      }}
      aria-label={`${pattern.width} x ${pattern.height} 拼豆图纸`}
    />
  );
}
