import type { BeadColor } from "../../types/bead";
import type { BeadPattern, PatternCell } from "../../types/pattern";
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
  if (!isInsidePattern(pattern, x, y)) {
    return pattern;
  }

  const current = pattern.cells[y][x];

  if (!isCellEmpty(current) && current.colorId === color.id) {
    return pattern;
  }

  return rebuildPattern(
    pattern,
    (cell) => (cell.x === x && cell.y === y ? colorCell(cell, color) : cell),
    [color]
  );
}

export function erasePatternCell(pattern: BeadPattern, x: number, y: number): BeadPattern {
  if (!isInsidePattern(pattern, x, y)) {
    return pattern;
  }

  const current = pattern.cells[y][x];

  if (isCellEmpty(current)) {
    return pattern;
  }

  return rebuildPattern(pattern, (cell) => (cell.x === x && cell.y === y ? emptyCell(cell) : cell));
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
  const visited = new Set<string>();
  const cellsToErase = new Set<string>();
  const queue: Array<[number, number]> = [[x, y]];

  while (queue.length > 0) {
    const [currentX, currentY] = queue.shift() ?? [0, 0];
    const key = cellKey(currentX, currentY);

    if (visited.has(key) || !isInsidePattern(pattern, currentX, currentY)) {
      continue;
    }

    visited.add(key);

    const cell = pattern.cells[currentY][currentX];

    if (isCellEmpty(cell) || cell.colorId !== targetColorId) {
      continue;
    }

    cellsToErase.add(key);
    queue.push(
      [currentX + 1, currentY],
      [currentX - 1, currentY],
      [currentX, currentY + 1],
      [currentX, currentY - 1]
    );
  }

  if (cellsToErase.size === 0) {
    return pattern;
  }

  return rebuildPattern(pattern, (cell) =>
    cellsToErase.has(cellKey(cell.x, cell.y)) ? emptyCell(cell) : cell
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
