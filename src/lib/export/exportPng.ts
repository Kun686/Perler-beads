import type { BeadPattern } from "../../types/pattern";
import type { GeneratorSettings } from "../../types/settings";
import { renderPatternToCanvas } from "./renderPatternCanvas";
import { createPngRenderOptions } from "./patternRenderPresets";

export async function downloadPatternPng(
  pattern: BeadPattern,
  settings: GeneratorSettings
): Promise<void> {
  const canvas = document.createElement("canvas");

  renderPatternToCanvas(
    canvas,
    pattern,
    createPngRenderOptions(pattern.width, pattern.height, settings)
  );
  const blob = await canvasToPngBlob(canvas);
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");

    link.href = url;
    link.download = `bead-pattern-${pattern.width}x${pattern.height}.png`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("PNG 导出失败，请重试。"));
        }
      }, "image/png");
    } catch {
      reject(new Error("PNG 导出失败，请重试。"));
    }
  });
}
