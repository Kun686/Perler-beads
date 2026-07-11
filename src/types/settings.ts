export type CropMode = "cover" | "contain" | "stretch";
export type MaxColors = 8 | 16 | 32 | 64;
export type SamplingMode = "auto" | "dominant" | "smooth";
export type ImageMode = "cartoon" | "photo";
export type ColorDetail = "simple" | "standard" | "rich";
export type BackgroundMode = "preserve" | "empty" | "white-beads" | "color";
export type BackgroundTolerance = "conservative" | "balanced" | "broad";

export type GeneratorSettings = {
  width: number;
  height: number;
  paletteId: string;
  maxColors: MaxColors;
  cropMode: CropMode;
  backgroundColor: string;
  imageMode: ImageMode;
  colorDetail: ColorDetail;
  backgroundMode: BackgroundMode;
  backgroundTolerance: BackgroundTolerance;
  smallColorMergeCount: number;
  isolatedCleanupCount: number;
  showGrid: boolean;
  showColorCode: boolean;
  boardWidth: number;
  boardHeight: number;
};
