import { DEFAULT_PALETTE_ID } from "../beads/paletteRegistry";
import type { ColorDetail, GeneratorSettings, ImageMode, MaxColors } from "../../types/settings";

export const DEFAULT_GENERATOR_SETTINGS: GeneratorSettings = {
  width: 58,
  height: 58,
  paletteId: DEFAULT_PALETTE_ID,
  maxColors: 16,
  cropMode: "contain",
  backgroundColor: "#ffffff",
  imageMode: "cartoon",
  colorDetail: "standard",
  backgroundMode: "white-beads",
  backgroundTolerance: "balanced",
  samplingMode: "auto",
  colorMergeThreshold: 30,
  smallColorMergeCount: 0,
  isolatedCleanupCount: 0,
  showGrid: true,
  showColorCode: false,
  boardWidth: 29,
  boardHeight: 29,
  dithering: "none"
};

export function getMaxColorsForDetail(
  detail: ColorDetail,
  imageMode: ImageMode = "cartoon"
): MaxColors {
  switch (detail) {
    case "simple":
      return 8;
    case "rich":
      return imageMode === "photo" ? 64 : 32;
    default:
      return 16;
  }
}
