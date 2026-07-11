export const MAX_CANVAS_DIMENSION = 4096;
export const MAX_CANVAS_AREA = 12_000_000;

const UNSAFE_CANVAS_MESSAGE = "画布尺寸超出安全限制，请减小图纸尺寸后重试。";

export function fitCanvasCellSize(
  patternWidth: number,
  patternHeight: number,
  preferredCellSize: number
): number {
  assertPositiveInteger(patternWidth);
  assertPositiveInteger(patternHeight);
  assertPositiveInteger(preferredCellSize);

  const dimensionCellSize = Math.floor(
    Math.min(MAX_CANVAS_DIMENSION / patternWidth, MAX_CANVAS_DIMENSION / patternHeight)
  );
  const areaCellSize = Math.floor(
    Math.sqrt(MAX_CANVAS_AREA / patternWidth / patternHeight)
  );
  const fittedCellSize = Math.min(preferredCellSize, dimensionCellSize, areaCellSize);

  if (fittedCellSize < 1) {
    throw new Error(UNSAFE_CANVAS_MESSAGE);
  }

  return fittedCellSize;
}

export function assertSafeCanvasSize(width: number, height: number): void {
  assertPositiveInteger(width);
  assertPositiveInteger(height);

  if (
    width > MAX_CANVAS_DIMENSION ||
    height > MAX_CANVAS_DIMENSION ||
    width * height > MAX_CANVAS_AREA
  ) {
    throw new Error(UNSAFE_CANVAS_MESSAGE);
  }
}

function assertPositiveInteger(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(UNSAFE_CANVAS_MESSAGE);
  }
}
