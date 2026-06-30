import { useEffect, useRef } from "react";
import { renderPatternToCanvas } from "../lib/export/renderPatternCanvas";
import type { BeadPattern } from "../types/pattern";

type PatternCanvasProps = {
  pattern: BeadPattern;
  showGrid: boolean;
  showColorCode: boolean;
  mode: "overview" | "grid";
  zoom: number;
};

export function PatternCanvas({
  pattern,
  showGrid,
  showColorCode,
  mode,
  zoom
}: PatternCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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

    renderPatternToCanvas(canvas, pattern, {
      cellSize,
      showGrid: mode === "grid" && showGrid,
      showColorCode: mode === "grid" && showColorCode,
      showBoardLines: true
    });
  }, [cellSize, mode, pattern, showColorCode, showGrid]);

  return (
    <canvas
      ref={canvasRef}
      className="pattern-canvas"
      style={{
        width: `${pattern.width * cellSize * (zoom / 100)}px`,
        height: `${pattern.height * cellSize * (zoom / 100)}px`
      }}
      aria-label={`${pattern.width} x ${pattern.height} 拼豆图纸`}
    />
  );
}
