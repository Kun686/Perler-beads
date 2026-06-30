export type CropMode = "cover" | "contain" | "stretch";
export type DitheringMode = "none" | "light" | "strong";
export type MaxColors = 16 | 32 | 64;

export type GeneratorSettings = {
  width: number;
  height: number;
  maxColors: MaxColors;
  cropMode: CropMode;
  backgroundColor: string;
  showGrid: boolean;
  showColorCode: boolean;
  boardWidth: number;
  boardHeight: number;
  dithering: DitheringMode;
};
