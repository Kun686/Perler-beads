export type CropMode = "cover" | "contain" | "stretch";
export type DitheringMode = "none" | "light" | "strong";
export type MaxColors = 8 | 16 | 32 | 64;
export type SamplingMode = "auto" | "dominant" | "smooth";
export type ImageMode = "cartoon" | "photo";
export type ColorDetail = "simple" | "standard" | "rich";
export type BackgroundMode = "white-beads" | "empty" | "color";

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
  samplingMode: SamplingMode;
  colorMergeThreshold: number;
  smallColorMergeCount: number;
  isolatedCleanupCount: number;
  removeBackground: boolean;
  showGrid: boolean;
  showColorCode: boolean;
  boardWidth: number;
  boardHeight: number;
  dithering: DitheringMode;
};
