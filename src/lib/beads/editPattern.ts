import type { BeadColor } from "../../types/bead";
import type { BeadPattern, PatternCell } from "../../types/pattern";
import type { GridPoint } from "../editor/interpolateGridLine";
import { countColors } from "./countColors";

export const EMPTY_CELL_COLOR_ID = "__empty__";
export const EMPTY_CELL_HEX = "#FFFFFF";

export function replacePatternColor(
  pattern: BeadPattern,
  sourceColorId: string,
  targetColor: BeadColor
): BeadPattern {
  if (sourceColorId === targetColor.id) {
    return pattern;
  }

  return rebuildPattern(
    pattern,
    (cell) =>
      isCellEmpty(cell) || cell.colorId !== sourceColorId ? cell : colorCell(cell, targetColor),
    [targetColor]
  );
}

export function paintPatternCell(
  pattern: BeadPattern,
  x: number,
  y: number,
  color: BeadColor
): BeadPattern {
  return paintPatternCells(pattern, [{ x, y }], color);
}

export function erasePatternCell(pattern: BeadPattern, x: number, y: number): BeadPattern {
  return erasePatternCells(pattern, [{ x, y }]);
}

export function paintPatternCells(
  pattern: BeadPattern,
  positions: readonly GridPoint[],
  color: BeadColor
): BeadPattern {
  return updatePatternCells(pattern, positions, color);
}

export function erasePatternCells(
  pattern: BeadPattern,
  positions: readonly GridPoint[]
): BeadPattern {
  return updatePatternCells(pattern, positions, null);
}

export function floodErasePatternColor(pattern: BeadPattern, x: number, y: number): BeadPattern {
  if (!isInsidePattern(pattern, x, y)) {
    return pattern;
  }

  const start = pattern.cells[y][x];

  if (isCellEmpty(start)) {
    return pattern;
  }

  const targetColorId = start.colorId;
  const visited = new Uint8Array(pattern.width * pattern.height);
  const startIndex = y * pattern.width + x;
  const queue = [startIndex];
  visited[startIndex] = 1;

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const currentIndex = queue[queueIndex];
    const currentY = Math.floor(currentIndex / pattern.width);
    const currentX = currentIndex - currentY * pattern.width;

    for (const [nextX, nextY] of [
      [currentX + 1, currentY],
      [currentX - 1, currentY],
      [currentX, currentY + 1],
      [currentX, currentY - 1]
    ]) {
      if (!isInsidePattern(pattern, nextX, nextY)) {
        continue;
      }

      const nextIndex = nextY * pattern.width + nextX;
      const nextCell = pattern.cells[nextY][nextX];

      if (
        visited[nextIndex] === 1 ||
        isCellEmpty(nextCell) ||
        nextCell.colorId !== targetColorId
      ) {
        continue;
      }

      visited[nextIndex] = 1;
      queue.push(nextIndex);
    }
  }

  return rebuildPattern(pattern, (cell) =>
    visited[cell.y * pattern.width + cell.x] === 1 ? emptyCell(cell) : cell
  );
}

export function mirrorPatternHorizontally(pattern: BeadPattern): BeadPattern {
  const cells = pattern.cells.map((row, y) =>
    row
      .slice()
      .reverse()
      .map((cell, x) => ({ ...cell, x, y }))
  );

  return recalculatePattern({ ...pattern, cells });
}

export function isCellEmpty(cell: PatternCell): boolean {
  return cell.isEmpty === true || cell.colorId === EMPTY_CELL_COLOR_ID;
}

function updatePatternCells(
  pattern: BeadPattern,
  positions: readonly GridPoint[],
  color: BeadColor | null
): BeadPattern {
  const uniquePositions = new Map<string, GridPoint>();

  for (const position of positions) {
    if (isInsidePattern(pattern, position.x, position.y)) {
      uniquePositions.set(cellKey(position.x, position.y), position);
    }
  }

  let cells = pattern.cells;
  const clonedRows = new Map<number, PatternCell[]>();
  const colorCounts = { ...pattern.colorCounts };
  let totalBeads = pattern.totalBeads;
  let changed = false;

  for (const { x, y } of uniquePositions.values()) {
    const current = (clonedRows.get(y) ?? pattern.cells[y])[x];

    if (color ? (!isCellEmpty(current) && current.colorId === color.id) : isCellEmpty(current)) {
      continue;
    }

    if (!changed) {
      cells = pattern.cells.slice();
      changed = true;
    }

    let row = clonedRows.get(y);
    if (!row) {
      row = pattern.cells[y].slice();
      clonedRows.set(y, row);
      cells[y] = row;
    }

    if (!isCellEmpty(current)) {
      decrementColorCount(colorCounts, current.colorId);
      if (!color) {
        totalBeads -= 1;
      }
    } else if (color) {
      totalBeads += 1;
    }

    if (color) {
      colorCounts[color.id] = (colorCounts[color.id] ?? 0) + 1;
      row[x] = colorCell(current, color);
    } else {
      row[x] = emptyCell(current);
    }
  }

  if (!changed) {
    return pattern;
  }

  const palette = uniqueColorsById(color ? [...pattern.palette, color] : pattern.palette)
    .filter((paletteColor) => Boolean(colorCounts[paletteColor.id]));

  return {
    ...pattern,
    cells,
    palette,
    colorCounts,
    emptyCells: pattern.canvasCells - totalBeads,
    totalBeads
  };
}

function decrementColorCount(colorCounts: Record<string, number>, colorId: string): void {
  const nextCount = (colorCounts[colorId] ?? 0) - 1;

  if (nextCount > 0) {
    colorCounts[colorId] = nextCount;
  } else {
    delete colorCounts[colorId];
  }
}

function rebuildPattern(
  pattern: BeadPattern,
  mapCell: (cell: PatternCell) => PatternCell,
  extraPaletteColors: BeadColor[] = []
): BeadPattern {
  const cells = pattern.cells.map((row) => row.map((cell) => mapCell(cell)));

  return recalculatePattern({ ...pattern, cells }, extraPaletteColors);
}

function recalculatePattern(pattern: BeadPattern, extraPaletteColors: BeadColor[] = []): BeadPattern {
  const colorCounts = countColors(pattern.cells);
  const usedIds = new Set(Object.keys(colorCounts));
  const sourcePalette = uniqueColorsById([...pattern.palette, ...extraPaletteColors]);
  const usedPalette = sourcePalette.filter((color) => usedIds.has(color.id));
  const missingUsedColors = findUsedColors(pattern.cells).filter(
    (color) => !usedPalette.some((paletteColor) => paletteColor.id === color.id)
  );
  const palette = [...usedPalette, ...missingUsedColors];
  const canvasCells = pattern.width * pattern.height;
  const totalBeads = Object.values(colorCounts).reduce((sum, count) => sum + count, 0);

  return {
    ...pattern,
    palette,
    colorCounts,
    canvasCells,
    emptyCells: canvasCells - totalBeads,
    totalBeads
  };
}

function uniqueColorsById(colors: BeadColor[]): BeadColor[] {
  const unique = new Map<string, BeadColor>();

  for (const color of colors) {
    unique.set(color.id, color);
  }

  return [...unique.values()];
}

function findUsedColors(cells: PatternCell[][]): BeadColor[] {
  const colors = new Map<string, BeadColor>();

  for (const row of cells) {
    for (const cell of row) {
      if (!isCellEmpty(cell) && !colors.has(cell.colorId)) {
        colors.set(cell.colorId, {
          id: cell.colorId,
          code: cell.code,
          name: cell.code,
          hex: cell.hex,
          rgb: hexToRgb(cell.hex)
        });
      }
    }
  }

  return [...colors.values()];
}

function colorCell(cell: PatternCell, color: BeadColor): PatternCell {
  return {
    ...cell,
    colorId: color.id,
    code: color.code,
    hex: color.hex,
    isEmpty: false
  };
}

function emptyCell(cell: PatternCell): PatternCell {
  return {
    ...cell,
    colorId: EMPTY_CELL_COLOR_ID,
    code: "",
    hex: EMPTY_CELL_HEX,
    isEmpty: true
  };
}

function isInsidePattern(pattern: BeadPattern, x: number, y: number): boolean {
  return x >= 0 && x < pattern.width && y >= 0 && y < pattern.height;
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}
