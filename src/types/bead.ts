export type RgbColor = {
  r: number;
  g: number;
  b: number;
};

export type BeadColor = {
  id: string;
  code: string;
  name: string;
  hex: string;
  rgb: RgbColor;
};
