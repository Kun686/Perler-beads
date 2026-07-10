import { rgbToLab } from "../color/lab";
import type { RgbColor } from "../../types/bead";
import type { GridSample, RgbaSample } from "../../types/processing";
import type { BackgroundMode, CropMode, SamplingMode } from "../../types/settings";
import { applyConnectedBackgroundMode, sampleCartoonCell } from "./cartoonSampling";

export type ResizeImageToGridOptions = {
  samplingMode?: SamplingMode;
  colorMergeThreshold?: number;
  removeBackground?: boolean;
  backgroundMode?: BackgroundMode;
};

export function resizeImageToGrid(
  image: HTMLImageElement,
  width: number,
  height: number,
  cropMode: CropMode,
  backgroundColor: string,
  options: ResizeImageToGridOptions = {}
): ImageData {
  if (options.samplingMode !== "smooth") {
    return samplesToImageData(
      resizeImageToSamples(image, width, height, cropMode, backgroundColor, options)
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    throw new Error("当前浏览器不支持 Canvas 处理。");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawImageToContext(context, image, width, height, cropMode, backgroundColor);

  return context.getImageData(0, 0, width, height);
}

export function resizeImageToSamples(
  image: HTMLImageElement,
  width: number,
  height: number,
  cropMode: CropMode,
  backgroundColor: string,
  options: ResizeImageToGridOptions = {}
): GridSample[][] {
  const sampleScale = getCartoonSampleScale(width, height);
  const sampleWidth = width * sampleScale;
  const sampleHeight = height * sampleScale;
  const canvas = document.createElement("canvas");
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    throw new Error("当前浏览器不支持 Canvas 处理。");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawImageToContext(context, image, sampleWidth, sampleHeight, cropMode, "#ffffff");

  const imageData = context.getImageData(0, 0, sampleWidth, sampleHeight);
  const detectedBackgroundColor = detectDominantEdgeBackground(imageData);
  const backgroundRgb = hexToRgb(backgroundColor);

  const samples = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) =>
      sampleCartoonCell(readCellSamples(imageData, x, y, sampleScale), {
        backgroundColor: backgroundRgb,
        detectedBackgroundColor,
        removeBackground: options.removeBackground ?? false
      })
    )
  );

  const backgroundMode = options.backgroundMode ??
    (options.removeBackground ? "empty" : "white-beads");

  return applyConnectedBackgroundMode(samples, backgroundMode, backgroundRgb);
}

function drawImageToContext(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  cropMode: CropMode,
  backgroundColor: string
): void {
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, width, height);

  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;

  if (cropMode === "stretch") {
    context.drawImage(image, 0, 0, width, height);
    return;
  }

  const scale =
    cropMode === "cover"
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;

  context.drawImage(
    image,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight
  );
}

function readCellSamples(
  imageData: ImageData,
  cellX: number,
  cellY: number,
  sampleScale: number
): RgbaSample[] {
  const samples: RgbaSample[] = [];
  const startX = cellX * sampleScale;
  const startY = cellY * sampleScale;
  const centerStart = sampleScale * 0.25;
  const centerEnd = sampleScale * 0.75;

  for (let localY = 0; localY < sampleScale; localY += 1) {
    for (let localX = 0; localX < sampleScale; localX += 1) {
      const x = startX + localX;
      const y = startY + localY;
      const index = (y * imageData.width + x) * 4;
      const isCenter =
        localX >= centerStart &&
        localX < centerEnd &&
        localY >= centerStart &&
        localY < centerEnd;

      samples.push({
        r: imageData.data[index] ?? 255,
        g: imageData.data[index + 1] ?? 255,
        b: imageData.data[index + 2] ?? 255,
        a: imageData.data[index + 3] ?? 255,
        weight: isCenter ? 1.2 : 1
      });
    }
  }

  return samples;
}

function detectDominantEdgeBackground(imageData: ImageData): RgbColor {
  const clusters = new Map<
    string,
    { red: number; green: number; blue: number; count: number }
  >();
  const inset = Math.max(1, Math.floor(Math.min(imageData.width, imageData.height) * 0.04));
  const points: Array<[number, number]> = [];

  for (let offset = 0; offset < inset; offset += 1) {
    for (let x = 0; x < imageData.width; x += Math.max(1, Math.floor(inset / 2))) {
      points.push([x, offset], [x, imageData.height - 1 - offset]);
    }
    for (let y = 0; y < imageData.height; y += Math.max(1, Math.floor(inset / 2))) {
      points.push([offset, y], [imageData.width - 1 - offset, y]);
    }
  }

  for (const [x, y] of points) {
    const rgb = readImageDataPixel(imageData, x, y);
    const lab = rgbToLab(rgb);
    const key = `${Math.round(lab.l / 8)},${Math.round(lab.a / 10)},${Math.round(lab.b / 10)}`;
    const cluster = clusters.get(key) ?? { red: 0, green: 0, blue: 0, count: 0 };
    cluster.red += rgb.r;
    cluster.green += rgb.g;
    cluster.blue += rgb.b;
    cluster.count += 1;
    clusters.set(key, cluster);
  }

  const dominant = [...clusters.values()].sort((a, b) => b.count - a.count)[0];

  if (!dominant) {
    return { r: 255, g: 255, b: 255 };
  }

  return {
    r: Math.round(dominant.red / dominant.count),
    g: Math.round(dominant.green / dominant.count),
    b: Math.round(dominant.blue / dominant.count)
  };
}

function samplesToImageData(samples: GridSample[][]): ImageData {
  const height = samples.length;
  const width = samples[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const rgb = samples[y][x].candidates[0]?.rgb ?? { r: 255, g: 255, b: 255 };
      data[index] = rgb.r;
      data[index + 1] = rgb.g;
      data[index + 2] = rgb.b;
      data[index + 3] = 255;
    }
  }

  return new ImageData(data, width, height);
}

function readImageDataPixel(imageData: ImageData, x: number, y: number): RgbColor {
  const index = (y * imageData.width + x) * 4;
  return {
    r: imageData.data[index] ?? 255,
    g: imageData.data[index + 1] ?? 255,
    b: imageData.data[index + 2] ?? 255
  };
}

function getCartoonSampleScale(width: number, height: number): number {
  const largest = Math.max(width, height);
  if (largest <= 80) return 10;
  if (largest <= 160) return 8;
  return 6;
}

function hexToRgb(hex: string): RgbColor {
  const normalized = hex.replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}
