export type BeadBrand = "artkal" | "hama" | "perler" | "custom";

export type BeadMaterial = "hard" | "soft" | "unknown";

export type RgbColor = {
  r: number;
  g: number;
  b: number;
};

export type BeadPaletteColor = {
  id: string;
  brand: BeadBrand;
  paletteId: string;
  series: string;
  sizeMm: number | null;
  material: BeadMaterial;
  code: string;
  group: string;
  family: string;
  name: string;
  nameEn: string;
  nameZh: string;
  hex: string;
  rgb: RgbColor;
  source: string;
};

export type BeadPalette = {
  id: string;
  brand: BeadBrand;
  name: string;
  description: string;
  colors: BeadPaletteColor[];
  source: string;
};
