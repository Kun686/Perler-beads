import type { BoardInfo } from "../../types/pattern";

export function splitBoards(
  patternWidth: number,
  patternHeight: number,
  boardWidth: number,
  boardHeight: number
): BoardInfo {
  if (patternWidth <= 0 || patternHeight <= 0 || boardWidth <= 0 || boardHeight <= 0) {
    throw new Error("Pattern and board dimensions must be positive.");
  }

  const columns = Math.ceil(patternWidth / boardWidth);
  const rows = Math.ceil(patternHeight / boardHeight);

  return {
    width: boardWidth,
    height: boardHeight,
    columns,
    rows,
    total: columns * rows
  };
}
