import type { BeadPattern } from "../../types/pattern";
import type { GeneratorSettings } from "../../types/settings";
import { renderPatternToCanvas } from "./renderPatternCanvas";

export function downloadPatternPng(pattern: BeadPattern, settings: GeneratorSettings): void {
  const canvas = document.createElement("canvas");

  renderPatternToCanvas(canvas, pattern, {
    cellSize: settings.showColorCode ? 24 : 14,
    showGrid: settings.showGrid,
    showColorCode: settings.showColorCode,
    showBoardLines: true
  });

  canvas.toBlob((blob) => {
    if (!blob) {
      throw new Error("PNG 导出失败，请重试。");
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `bead-pattern-${pattern.width}x${pattern.height}.png`;
    link.click();
    URL.revokeObjectURL(url);
  }, "image/png");
}
