import type { GeneratorSettings } from "../../types/settings";
import { fitCanvasCellSize } from "./canvasSizing";
import type { RenderPatternOptions } from "./renderPatternCanvas";

type PreviewRenderInput = {
  cellSize: number;
  mode: "overview" | "grid";
  showGrid: boolean;
  showColorCode: boolean;
  visibleColorId: string | null;
};

export function createPreviewRenderOptions(input: PreviewRenderInput): RenderPatternOptions {
  return {
    cellSize: input.cellSize,
    showGrid: input.mode === "grid" && input.showGrid,
    showColorCode: input.mode === "grid" && input.showColorCode,
    showBoardLines: input.mode === "grid",
    showBoardLabels: false,
    visibleColorId: input.visibleColorId
  };
}

export function createPngRenderOptions(
  patternWidth: number,
  patternHeight: number,
  _settings: GeneratorSettings
): RenderPatternOptions {
  return {
    cellSize: fitCanvasCellSize(patternWidth, patternHeight, 22),
    showGrid: true,
    showColorCode: true,
    showBoardLines: true,
    showBoardLabels: false
  };
}
