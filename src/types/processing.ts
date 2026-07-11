import type { RgbColor } from "./bead";

export type RgbaSample = RgbColor & {
  a?: number;
  weight?: number;
};

export type BackgroundCellFeature = {
  rgb: RgbColor;
  transparentCoverage: number;
  outlineCoverage: number;
  saturatedCoverage: number;
};

export type BackgroundAnalysis = {
  mask: boolean[][];
  detectedColor: RgbColor;
  confidence: number;
  backgroundCells: number;
  foregroundCells: number;
};

export type GridCandidateKind = "outline" | "background" | "color";

export type GridColorCandidate = {
  kind: GridCandidateKind;
  rgb: RgbColor;
  coverage: number;
  score: number;
  protected: boolean;
};

export type GridSample = {
  candidates: GridColorCandidate[];
  confidence: number;
  edgeCoverage: number;
  backgroundCoverage: number;
  isEmpty: boolean;
};

export type CartoonSamplingOptions = {
  backgroundColor: RgbColor;
  detectedBackgroundColor: RgbColor;
  removeBackground: boolean;
};
