import { rgbToLab } from "../color/lab";
import type { RgbColor } from "../../types/bead";
import type {
  BackgroundCellFeature,
  GridSample,
  ProcessedImageSamples,
  RgbaSample
} from "../../types/processing";
import type {
  BackgroundMode,
  BackgroundTolerance,
  CropMode,
  GeneratorSettings,
  ImageMode,
  SamplingMode
} from "../../types/settings";
import { analyzeBackground, applyBackgroundMode } from "./backgroundAnalysis";
import { sampleCartoonCell, samplePhotoCell } from "./cartoonSampling";

export type ResizeImageToGridOptions = {
  samplingMode?: SamplingMode;
  colorMergeThreshold?: number;
  removeBackground?: boolean;
  backgroundMode?: BackgroundMode;
  backgroundTolerance?: BackgroundTolerance;
};

type ProcessingSettings = Pick<
  GeneratorSettings,
  | "width"
  | "height"
  | "cropMode"
  | "imageMode"
  | "backgroundMode"
  | "backgroundColor"
  | "backgroundTolerance"
>;

export function processImageToSamples(
  image: HTMLImageElement,
  settings: ProcessingSettings
): ProcessedImageSamples {
  const sampleScale = getSampleScale(settings.width, settings.height);
  const sampleWidth = settings.width * sampleScale;
  const sampleHeight = settings.height * sampleScale;
  const canvas = document.createElement("canvas");
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawImageToContext(
    context,
    image,
    sampleWidth,
    sampleHeight,
    settings.cropMode
  );

  const imageData = context.getImageData(0, 0, sampleWidth, sampleHeight);
  const samples: GridSample[][] = [];
  const features: BackgroundCellFeature[][] = [];

  for (let y = 0; y < settings.height; y += 1) {
    const sampleRow: GridSample[] = [];
    const featureRow: BackgroundCellFeature[] = [];

    for (let x = 0; x < settings.width; x += 1) {
      const processed = processCellSamples(
        readCellSamples(imageData, x, y, sampleScale),
        settings.imageMode
      );
      sampleRow.push(processed.sample);
      featureRow.push(processed.feature);
    }

    samples.push(sampleRow);
    features.push(featureRow);
  }

  const background = analyzeBackground(features, settings.backgroundTolerance);

  return {
    samples: applyBackgroundMode(
      samples,
      background,
      settings.backgroundMode,
      hexToRgb(settings.backgroundColor)
    ),
    background
  };
}

export function processCellSamples(
  samples: RgbaSample[],
  imageMode: ImageMode
): { sample: GridSample; feature: BackgroundCellFeature } {
  const sample =
    imageMode === "photo" ? samplePhotoCell(samples) : sampleCartoonCell(samples);

  return {
    sample,
    feature: backgroundFeature(samples, sample)
  };
}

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
    throw new Error("Canvas 2D context is unavailable.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawImageToContext(
    context,
    image,
    width,
    height,
    cropMode,
    backgroundColor
  );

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
  const backgroundMode =
    options.backgroundMode ?? (options.removeBackground ? "empty" : "white-beads");

  return processImageToSamples(image, {
    width,
    height,
    cropMode,
    imageMode: options.samplingMode === "smooth" ? "photo" : "cartoon",
    backgroundMode,
    backgroundColor,
    backgroundTolerance: options.backgroundTolerance ?? "balanced"
  }).samples;
}

function drawImageToContext(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  cropMode: CropMode,
  backgroundColor?: string
): void {
  context.clearRect(0, 0, width, height);

  if (backgroundColor) {
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, width, height);
  }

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
        r: imageData.data[index] ?? 0,
        g: imageData.data[index + 1] ?? 0,
        b: imageData.data[index + 2] ?? 0,
        a: imageData.data[index + 3] ?? 0,
        weight: isCenter ? 1.2 : 1
      });
    }
  }

  return samples;
}

function backgroundFeature(
  samples: RgbaSample[],
  sample: GridSample
): BackgroundCellFeature {
  let totalWeight = 0;
  let opaqueWeight = 0;
  let transparentWeight = 0;
  let saturatedWeight = 0;
  let red = 0;
  let green = 0;
  let blue = 0;

  for (const pixel of samples) {
    const sourceWeight = Math.max(0, pixel.weight ?? 1);
    const alpha = Math.max(0, Math.min(255, pixel.a ?? 255)) / 255;
    const visibleWeight = sourceWeight * alpha;
    totalWeight += sourceWeight;
    opaqueWeight += visibleWeight;
    transparentWeight += sourceWeight * (1 - alpha);
    red += pixel.r * visibleWeight;
    green += pixel.g * visibleWeight;
    blue += pixel.b * visibleWeight;

    if (visibleWeight > 0) {
      const lab = rgbToLab(pixel);

      if (Math.hypot(lab.a, lab.b) >= 45) {
        saturatedWeight += visibleWeight;
      }
    }
  }

  return {
    rgb:
      opaqueWeight > 0
        ? {
            r: clampChannel(red / opaqueWeight),
            g: clampChannel(green / opaqueWeight),
            b: clampChannel(blue / opaqueWeight)
          }
        : { r: 255, g: 255, b: 255 },
    transparentCoverage: coverage(transparentWeight, totalWeight),
    outlineCoverage: sample.edgeCoverage,
    saturatedCoverage: coverage(saturatedWeight, totalWeight)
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

function getSampleScale(width: number, height: number): number {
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

function coverage(weight: number, totalWeight: number): number {
  return totalWeight <= 0 ? 0 : weight / totalWeight;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}
