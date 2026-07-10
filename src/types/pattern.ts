import type { BeadColor } from "./bead";

export type PatternCell = {
  x: number;
  y: number;
  colorId: string;
  hex: string;
  code: string;
  isEmpty?: boolean;
};

export type BoardInfo = {
  width: number;
  height: number;
  columns: number;
  rows: number;
  total: number;
};

export type BeadPattern = {
  width: number;
  height: number;
  cells: PatternCell[][];
  palette: BeadColor[];
  colorCounts: Record<string, number>;
  canvasCells: number;
  emptyCells: number;
  totalBeads: number;
  board: BoardInfo;
};
