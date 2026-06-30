import type { BeadPattern } from "../../types/pattern";

export type RenderPatternOptions = {
  cellSize: number;
  showGrid: boolean;
  showColorCode: boolean;
  showBoardLines: boolean;
};

export function renderPatternToCanvas(
  canvas: HTMLCanvasElement,
  pattern: BeadPattern,
  options: RenderPatternOptions
): void {
  const { cellSize, showGrid, showColorCode, showBoardLines } = options;
  const width = pattern.width * cellSize;
  const height = pattern.height * cellSize;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("当前浏览器不支持 Canvas 渲染。");
  }

  canvas.width = width;
  canvas.height = height;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);

  for (const row of pattern.cells) {
    for (const cell of row) {
      context.fillStyle = cell.hex;
      context.fillRect(cell.x * cellSize, cell.y * cellSize, cellSize, cellSize);
    }
  }

  if (showColorCode && cellSize >= 14) {
    drawColorCodes(context, pattern, cellSize);
  }

  if (showGrid) {
    drawGrid(context, pattern.width, pattern.height, cellSize);
  }

  if (showBoardLines) {
    drawBoardLines(context, pattern, cellSize);
  }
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
  cellSize: number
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

  if (cellSize >= 8) {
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
  cellSize: number
): void {
  context.save();
  context.font = `${Math.min(10, Math.max(7, cellSize * 0.42))}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const row of pattern.cells) {
    for (const cell of row) {
      context.fillStyle = readableTextColor(cell.hex);
      context.fillText(
        cell.code,
        cell.x * cellSize + cellSize / 2,
        cell.y * cellSize + cellSize / 2
      );
    }
  }

  context.restore();
}

function readableTextColor(hex: string): string {
  const normalized = hex.replace("#", "");
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;

  return luminance > 145 ? "#111827" : "#ffffff";
}
