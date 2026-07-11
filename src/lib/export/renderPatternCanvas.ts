import type { BeadPattern } from "../../types/pattern";
import { isCellEmpty } from "../beads/editPattern";
import { assertSafeCanvasSize } from "./canvasSizing";

export type RenderPatternOptions = {
  cellSize: number;
  showGrid: boolean;
  showColorCode: boolean;
  showBoardLines: boolean;
  showBoardLabels?: boolean;
  visibleColorId?: string | null;
};

type RenderPoint = { x: number; y: number };

export function renderPatternToCanvas(
  canvas: HTMLCanvasElement,
  pattern: BeadPattern,
  options: RenderPatternOptions
): void {
  const {
    cellSize,
    showGrid,
    showColorCode,
    showBoardLines,
    showBoardLabels = true,
    visibleColorId = null
  } = options;
  const width = pattern.width * cellSize;
  const height = pattern.height * cellSize;

  assertSafeCanvasSize(width, height);

  try {
    if (canvas.width !== width) {
      canvas.width = width;
    }
    if (canvas.height !== height) {
      canvas.height = height;
    }
  } catch {
    throw new Error("Canvas 分配失败，请减小图纸尺寸后重试。");
  }

  const context = getCanvasContext(canvas);

  context.clearRect(0, 0, width, height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);

  for (const row of pattern.cells) {
    for (const cell of row) {
      drawPatternCell(context, cell, cellSize, visibleColorId);
    }
  }

  if (showColorCode && cellSize >= 8) {
    drawColorCodes(context, pattern, cellSize, visibleColorId);
  }

  if (showGrid) {
    drawGrid(context, pattern.width, pattern.height, cellSize);
  }

  if (showBoardLines) {
    drawBoardLines(context, pattern, cellSize, showBoardLabels);
  }
}

export function renderPatternChangesToCanvas(
  canvas: HTMLCanvasElement,
  previousPattern: BeadPattern,
  pattern: BeadPattern,
  options: RenderPatternOptions
): void {
  const width = pattern.width * options.cellSize;
  const height = pattern.height * options.cellSize;

  assertSafeCanvasSize(width, height);

  if (!canRenderChanges(canvas, previousPattern, pattern, options, width, height)) {
    renderPatternToCanvas(canvas, pattern, options);
    return;
  }

  const changedCells = collectChangedCells(previousPattern, pattern);

  if (!changedCells) {
    renderPatternToCanvas(canvas, pattern, options);
    return;
  }

  if (changedCells.length === 0) {
    return;
  }

  const context = getCanvasContext(canvas);
  const visibleColorId = options.visibleColorId ?? null;

  context.save();
  if (options.showColorCode && options.cellSize >= 8) {
    const fontSize = fitColorCodeFontSize(
      context,
      pattern,
      options.cellSize,
      visibleColorId
    );
    context.font = `${fontSize}px Arial, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
  }

  for (const cell of changedCells) {
    drawPatternCell(context, cell, options.cellSize, visibleColorId);

    if (options.showColorCode && options.cellSize >= 8) {
      drawColorCode(context, cell, options.cellSize, visibleColorId);
    }
  }
  context.restore();

  if (options.showGrid) {
    drawGridSegments(context, changedCells, pattern.width, options.cellSize);
  }

  if (options.showBoardLines) {
    drawBoardLineSegments(context, changedCells, pattern, options.cellSize);
  }
}

function getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  let context: CanvasRenderingContext2D | null;

  try {
    context = canvas.getContext("2d");
  } catch {
    throw new Error("Canvas 渲染上下文创建失败，请重试。");
  }

  if (!context) {
    throw new Error("Canvas 渲染上下文创建失败，请重试。");
  }

  return context;
}

function drawPatternCell(
  context: CanvasRenderingContext2D,
  cell: BeadPattern["cells"][number][number],
  cellSize: number,
  visibleColorId: string | null
): void {
  if (isCellEmpty(cell)) {
    drawEmptyCell(context, cell.x, cell.y, cellSize);
    return;
  }

  const shouldShowCell = !visibleColorId || cell.colorId === visibleColorId;
  context.fillStyle = shouldShowCell ? cell.hex : "#e3e8eb";
  context.fillRect(cell.x * cellSize, cell.y * cellSize, cellSize, cellSize);
}

function canRenderChanges(
  canvas: HTMLCanvasElement,
  previousPattern: BeadPattern,
  pattern: BeadPattern,
  options: RenderPatternOptions,
  width: number,
  height: number
): boolean {
  return (
    canvas.width === width &&
    canvas.height === height &&
    previousPattern.width === pattern.width &&
    previousPattern.height === pattern.height &&
    previousPattern.board.width === pattern.board.width &&
    previousPattern.board.height === pattern.board.height &&
    !options.showBoardLabels &&
    (
      !options.showColorCode ||
      options.cellSize < 8 ||
      colorCodeSignature(previousPattern, options.visibleColorId ?? null) ===
        colorCodeSignature(pattern, options.visibleColorId ?? null)
    )
  );
}

function collectChangedCells(
  previousPattern: BeadPattern,
  pattern: BeadPattern
): BeadPattern["cells"][number] | null {
  const changedCells: BeadPattern["cells"][number] = [];

  for (let y = 0; y < pattern.height; y += 1) {
    const previousRow = previousPattern.cells[y];
    const row = pattern.cells[y];

    if (!previousRow || !row || previousRow.length !== row.length) {
      return null;
    }

    if (previousRow === row) {
      continue;
    }

    for (let x = 0; x < row.length; x += 1) {
      const previousCell = previousRow[x];
      const cell = row[x];

      if (!previousCell || !cell) {
        return null;
      }

      if (
        previousCell.colorId !== cell.colorId ||
        previousCell.code !== cell.code ||
        previousCell.hex !== cell.hex ||
        isCellEmpty(previousCell) !== isCellEmpty(cell)
      ) {
        changedCells.push(cell);
      }
    }
  }

  return changedCells;
}

function colorCodeSignature(pattern: BeadPattern, visibleColorId: string | null): string {
  return getVisibleColorCodes(pattern, visibleColorId).sort().join("\u0000");
}

function drawGridSegments(
  context: CanvasRenderingContext2D,
  cells: readonly RenderPoint[],
  patternWidth: number,
  cellSize: number
): void {
  const verticalSegments = new Set<number>();
  const horizontalSegments = new Set<number>();

  for (const cell of cells) {
    verticalSegments.add(cell.y * (patternWidth + 1) + cell.x);
    verticalSegments.add(cell.y * (patternWidth + 1) + cell.x + 1);
    horizontalSegments.add(cell.y * patternWidth + cell.x);
    horizontalSegments.add((cell.y + 1) * patternWidth + cell.x);
  }

  context.save();
  context.strokeStyle = "rgba(17, 24, 39, 0.22)";
  context.lineWidth = 1;
  context.beginPath();

  for (const segment of verticalSegments) {
    const y = Math.floor(segment / (patternWidth + 1));
    const x = segment - y * (patternWidth + 1);
    const position = x * cellSize + 0.5;
    context.moveTo(position, y * cellSize);
    context.lineTo(position, (y + 1) * cellSize);
  }

  for (const segment of horizontalSegments) {
    const y = Math.floor(segment / patternWidth);
    const x = segment - y * patternWidth;
    const position = y * cellSize + 0.5;
    context.moveTo(x * cellSize, position);
    context.lineTo((x + 1) * cellSize, position);
  }

  context.stroke();
  context.restore();
}

function drawBoardLineSegments(
  context: CanvasRenderingContext2D,
  cells: readonly RenderPoint[],
  pattern: BeadPattern,
  cellSize: number
): void {
  const verticalSegments = new Set<number>();
  const horizontalSegments = new Set<number>();

  for (const cell of cells) {
    for (const boundaryX of [cell.x, cell.x + 1]) {
      if (
        boundaryX > 0 &&
        boundaryX < pattern.width &&
        boundaryX % pattern.board.width === 0
      ) {
        verticalSegments.add(cell.y * (pattern.width + 1) + boundaryX);
      }
    }

    for (const boundaryY of [cell.y, cell.y + 1]) {
      if (
        boundaryY > 0 &&
        boundaryY < pattern.height &&
        boundaryY % pattern.board.height === 0
      ) {
        horizontalSegments.add(boundaryY * pattern.width + cell.x);
      }
    }
  }

  if (verticalSegments.size === 0 && horizontalSegments.size === 0) {
    return;
  }

  context.save();
  context.strokeStyle = "#111827";
  context.lineWidth = Math.max(2, Math.floor(cellSize / 5));
  context.beginPath();

  for (const segment of verticalSegments) {
    const y = Math.floor(segment / (pattern.width + 1));
    const x = segment - y * (pattern.width + 1);
    const position = x * cellSize;
    context.moveTo(position, y * cellSize);
    context.lineTo(position, (y + 1) * cellSize);
  }

  for (const segment of horizontalSegments) {
    const y = Math.floor(segment / pattern.width);
    const x = segment - y * pattern.width;
    const position = y * cellSize;
    context.moveTo(x * cellSize, position);
    context.lineTo((x + 1) * cellSize, position);
  }

  context.stroke();
  context.restore();
}

function drawEmptyCell(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number
): void {
  const left = x * cellSize;
  const top = y * cellSize;
  context.fillStyle = "#ffffff";
  context.fillRect(left, top, cellSize, cellSize);

  if (cellSize < 6) {
    return;
  }

  context.fillStyle = "#edf2f4";
  context.fillRect(left, top, cellSize / 2, cellSize / 2);
  context.fillRect(left + cellSize / 2, top + cellSize / 2, cellSize / 2, cellSize / 2);
}

function drawGrid(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  cellSize: number
): void {
  context.save();
  context.strokeStyle = "rgba(17, 24, 39, 0.22)";
  context.lineWidth = 1;
  context.beginPath();

  for (let x = 0; x <= width; x += 1) {
    const position = x * cellSize + 0.5;
    context.moveTo(position, 0);
    context.lineTo(position, height * cellSize);
  }

  for (let y = 0; y <= height; y += 1) {
    const position = y * cellSize + 0.5;
    context.moveTo(0, position);
    context.lineTo(width * cellSize, position);
  }

  context.stroke();
  context.restore();
}

function drawBoardLines(
  context: CanvasRenderingContext2D,
  pattern: BeadPattern,
  cellSize: number,
  showBoardLabels: boolean
): void {
  context.save();
  context.strokeStyle = "#111827";
  context.lineWidth = Math.max(2, Math.floor(cellSize / 5));

  for (let x = pattern.board.width; x < pattern.width; x += pattern.board.width) {
    const position = x * cellSize;
    context.beginPath();
    context.moveTo(position, 0);
    context.lineTo(position, pattern.height * cellSize);
    context.stroke();
  }

  for (let y = pattern.board.height; y < pattern.height; y += pattern.board.height) {
    const position = y * cellSize;
    context.beginPath();
    context.moveTo(0, position);
    context.lineTo(pattern.width * cellSize, position);
    context.stroke();
  }

  if (showBoardLabels && cellSize >= 8) {
    drawBoardLabels(context, pattern, cellSize);
  }

  context.restore();
}

function drawBoardLabels(
  context: CanvasRenderingContext2D,
  pattern: BeadPattern,
  cellSize: number
): void {
  context.font = `${Math.max(10, cellSize * 0.65)}px sans-serif`;
  context.textBaseline = "top";
  context.textAlign = "left";

  for (let row = 0; row < pattern.board.rows; row += 1) {
    for (let column = 0; column < pattern.board.columns; column += 1) {
      const boardNumber = row * pattern.board.columns + column + 1;
      const x = column * pattern.board.width * cellSize + 4;
      const y = row * pattern.board.height * cellSize + 4;
      const label = `B${boardNumber}`;
      const metrics = context.measureText(label);

      context.fillStyle = "rgba(255, 255, 255, 0.82)";
      context.fillRect(x - 2, y - 2, metrics.width + 8, cellSize + 4);
      context.fillStyle = "#111827";
      context.fillText(label, x + 2, y);
    }
  }
}

function drawColorCodes(
  context: CanvasRenderingContext2D,
  pattern: BeadPattern,
  cellSize: number,
  visibleColorId: string | null
): void {
  context.save();
  const fontSize = fitColorCodeFontSize(context, pattern, cellSize, visibleColorId);
  context.font = `${fontSize}px Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const row of pattern.cells) {
    for (const cell of row) {
      drawColorCode(context, cell, cellSize, visibleColorId);
    }
  }

  context.restore();
}

function drawColorCode(
  context: CanvasRenderingContext2D,
  cell: BeadPattern["cells"][number][number],
  cellSize: number,
  visibleColorId: string | null
): void {
  if (isCellEmpty(cell) || (visibleColorId && cell.colorId !== visibleColorId)) {
    return;
  }

  context.fillStyle = readableTextColor(cell.hex);
  context.fillText(
    cell.code,
    cell.x * cellSize + cellSize / 2,
    cell.y * cellSize + cellSize / 2
  );
}

function fitColorCodeFontSize(
  context: CanvasRenderingContext2D,
  pattern: BeadPattern,
  cellSize: number,
  visibleColorId: string | null
): number {
  const codes = getVisibleColorCodes(pattern, visibleColorId);
  const availableWidth = Math.max(1, cellSize - 2);
  let fontSize = Math.min(10, Math.max(7, cellSize * 0.42));

  if (codes.length === 0) {
    return fontSize;
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    context.font = `${fontSize}px Arial, sans-serif`;
    const widestCode = codes.reduce(
      (maxWidth, code) => Math.max(maxWidth, context.measureText(code).width),
      0
    );

    if (widestCode <= availableWidth || widestCode === 0) {
      break;
    }

    fontSize *= availableWidth / widestCode;
  }

  return fontSize;
}

function getVisibleColorCodes(
  pattern: BeadPattern,
  visibleColorId: string | null
): string[] {
  return [...new Set(
    pattern.palette
      .filter((color) => !visibleColorId || color.id === visibleColorId)
      .map((color) => color.code)
      .filter(Boolean)
  )];
}

function readableTextColor(hex: string): string {
  const normalized = hex.replace("#", "");
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;

  return luminance > 145 ? "#111827" : "#ffffff";
}
