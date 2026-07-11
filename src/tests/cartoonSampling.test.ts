import { afterEach, describe, expect, test, vi } from "vitest";
import {
  sampleCartoonCell,
  samplePhotoCell
} from "../lib/image/cartoonSampling";
import {
  processCellSamples,
  processImageToSamples
} from "../lib/image/resizeImageToGrid";
import type { RgbColor } from "../types/bead";
import type { RgbaSample } from "../types/processing";
import type {
  BackgroundMode,
  BackgroundTolerance,
  CropMode,
  ImageMode
} from "../types/settings";

function repeat(color: RgbaSample, count: number): RgbaSample[] {
  return Array.from({ length: count }, () => color);
}

type RasterImage = HTMLImageElement & {
  pixels: Uint8ClampedArray;
};

type ProcessingOverrides = {
  width?: number;
  height?: number;
  cropMode?: CropMode;
  imageMode?: ImageMode;
  backgroundMode?: BackgroundMode;
  backgroundColor?: string;
  backgroundTolerance?: BackgroundTolerance;
};

function rasterImage(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => [number, number, number, number?]
): HTMLImageElement {
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = pixelAt(x, y);
      const index = (y * width + x) * 4;
      pixels[index] = r;
      pixels[index + 1] = g;
      pixels[index + 2] = b;
      pixels[index + 3] = a;
    }
  }

  return {
    naturalWidth: width,
    naturalHeight: height,
    width,
    height,
    pixels
  } as unknown as RasterImage;
}

function installRasterCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn()
  };
  let pixels = new Uint8ClampedArray();

  const clearRect = vi.fn(() => {
    pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
  });
  const fillRect = vi.fn();
  const drawImage = vi.fn(
    (image: RasterImage, dx: number, dy: number, drawWidth: number, drawHeight: number) => {
      const sourceWidth = image.naturalWidth || image.width;
      const sourceHeight = image.naturalHeight || image.height;

      for (let y = 0; y < canvas.height; y += 1) {
        const sourceYRatio = (y + 0.5 - dy) / drawHeight;

        if (sourceYRatio < 0 || sourceYRatio >= 1) continue;

        for (let x = 0; x < canvas.width; x += 1) {
          const sourceXRatio = (x + 0.5 - dx) / drawWidth;

          if (sourceXRatio < 0 || sourceXRatio >= 1) continue;

          const sourceX = Math.min(sourceWidth - 1, Math.floor(sourceXRatio * sourceWidth));
          const sourceY = Math.min(sourceHeight - 1, Math.floor(sourceYRatio * sourceHeight));
          const sourceIndex = (sourceY * sourceWidth + sourceX) * 4;
          const targetIndex = (y * canvas.width + x) * 4;

          pixels[targetIndex] = image.pixels[sourceIndex];
          pixels[targetIndex + 1] = image.pixels[sourceIndex + 1];
          pixels[targetIndex + 2] = image.pixels[sourceIndex + 2];
          pixels[targetIndex + 3] = image.pixels[sourceIndex + 3];
        }
      }
    }
  );
  const context = {
    clearRect,
    fillRect,
    drawImage,
    getImageData: vi.fn(() => ({
      data: pixels.slice(),
      width: canvas.width,
      height: canvas.height
    })),
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low"
  } as unknown as CanvasRenderingContext2D;
  canvas.getContext.mockReturnValue(context);

  vi.stubGlobal("document", {
    createElement: vi.fn(() => canvas)
  });

  return { canvas, clearRect, fillRect, drawImage };
}

function process(
  image: HTMLImageElement,
  overrides: ProcessingOverrides = {}
) {
  return processImageToSamples(image, {
    width: 1,
    height: 1,
    cropMode: "stretch",
    imageMode: "photo",
    backgroundMode: "preserve",
    backgroundColor: "#ffffff",
    backgroundTolerance: "balanced",
    ...overrides
  });
}

function topRgb(result: ReturnType<typeof process>, x: number, y: number): RgbColor | undefined {
  return result.samples[y][x].candidates[0]?.rgb;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cartoon cell sampling", () => {
  test("prefers a covered black line over gray antialiasing", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 0, g: 0, b: 0 }, 24),
      ...repeat({ r: 115, g: 115, b: 115 }, 12),
      ...repeat({ r: 255, g: 255, b: 255 }, 64)
    ]);

    expect(sample.candidates[0].kind).toBe("outline");
    expect(sample.candidates[0].rgb).toEqual({ r: 0, g: 0, b: 0 });
    expect(sample.edgeCoverage).toBeCloseTo(0.36, 2);
    expect(sample.backgroundCoverage).toBe(0);
  });

  test("retains a small saturated yellow detail without outranking majority white", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 255, g: 210, b: 28 }, 16),
      ...repeat({ r: 122, g: 82, b: 48 }, 6),
      ...repeat({ r: 0, g: 0, b: 0 }, 8),
      ...repeat({ r: 255, g: 255, b: 255 }, 70)
    ]);
    const yellow = sample.candidates.find(
      (candidate) => candidate.rgb.r > 230 && candidate.rgb.g > 180 && candidate.rgb.b < 80
    );

    expect(sample.candidates[0]).toMatchObject({
      kind: "color",
      rgb: { r: 255, g: 255, b: 255 }
    });
    expect(yellow).toMatchObject({
      kind: "color",
      protected: true
    });
    expect(sample.candidates.indexOf(yellow!)).toBe(1);
  });

  test("ranks 90 percent exact white before saturated red", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 255, g: 255, b: 255 }, 90),
      ...repeat({ r: 255, g: 0, b: 0 }, 10)
    ]);

    expect(sample.candidates).toHaveLength(2);
    expect(sample.candidates[0]).toMatchObject({
      kind: "color",
      rgb: { r: 255, g: 255, b: 255 },
      coverage: 0.9
    });
    expect(sample.candidates[1]).toMatchObject({
      kind: "color",
      rgb: { r: 255, g: 0, b: 0 },
      coverage: 0.1
    });
  });

  test("keeps majority white ahead of a partial-alpha red antialias", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 255, g: 255, b: 255 }, 80),
      ...repeat({ r: 255, g: 0, b: 0, a: 128 }, 20)
    ]);

    expect(sample.candidates[0]).toMatchObject({
      rgb: { r: 255, g: 255, b: 255 },
      coverage: 0.8
    });
    expect(sample.candidates[1]).toMatchObject({
      rgb: { r: 255, g: 0, b: 0 }
    });
    expect(sample.candidates[1].coverage).toBeCloseTo((20 * 128) / (100 * 255), 6);
  });

  test("keeps enclosed neutral white as actual white", () => {
    const sample = sampleCartoonCell(repeat({ r: 255, g: 255, b: 255 }, 100));

    expect(sample.candidates[0].rgb).toEqual({ r: 255, g: 255, b: 255 });
    expect(sample.candidates[0].kind).toBe("color");
    expect(sample.isEmpty).toBe(false);
  });

  test("does not rewrite a white cell to the detected colored background", () => {
    const sample = sampleCartoonCell(repeat({ r: 255, g: 255, b: 255 }, 100));

    expect(sample.candidates.some((candidate) => candidate.rgb.r < 240)).toBe(false);
    expect(sample.backgroundCoverage).toBe(0);
  });

  test("clusters nearby red fill shades into one candidate", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 246, g: 31, b: 53 }, 32),
      ...repeat({ r: 235, g: 38, b: 58 }, 18),
      ...repeat({ r: 255, g: 255, b: 255 }, 50)
    ]);
    const redCandidates = sample.candidates.filter(
      (candidate) => candidate.kind === "color" && candidate.rgb.g < 100
    );

    expect(redCandidates).toHaveLength(1);
    expect(sample.candidates).toContainEqual(
      expect.objectContaining({
        kind: "color",
        rgb: { r: 255, g: 255, b: 255 }
      })
    );
    expect(sample.candidates[0].coverage).toBeCloseTo(0.5, 1);
  });

  test("keeps fully transparent cartoon cells empty without inventing a color", () => {
    const sample = sampleCartoonCell(
      repeat({ r: 40, g: 120, b: 220, a: 0 }, 100)
    );

    expect(sample.candidates).toEqual([]);
    expect(sample.isEmpty).toBe(true);
    expect(sample.backgroundCoverage).toBe(0);
  });

  test.each([
    ["cartoon", sampleCartoonCell],
    ["photo", samplePhotoCell]
  ] as const)("uses the effective opaque threshold for %s cells", (_name, sampler) => {
    const below = sampler([{ r: 255, g: 255, b: 255, a: 0.0009 * 255 }]);
    const above = sampler([{ r: 255, g: 255, b: 255, a: 0.0011 * 255 }]);

    expect(below.isEmpty).toBe(true);
    expect(below.candidates).toEqual([]);
    expect(above.isEmpty).toBe(false);
    expect(above.candidates[0].coverage).toBeCloseTo(0.0011, 8);
  });
});

describe("photo cell sampling", () => {
  test("returns one center-weighted opaque average and retains partial alpha coverage", () => {
    const sample = samplePhotoCell([
      { r: 255, g: 0, b: 0, a: 255, weight: 4 },
      { r: 0, g: 0, b: 255, a: 128, weight: 1 },
      { r: 0, g: 255, b: 0, a: 0, weight: 5 }
    ]);

    expect(sample.candidates).toHaveLength(1);
    expect(sample.candidates[0]).toMatchObject({
      kind: "color",
      rgb: { r: 227, g: 0, b: 28 },
      protected: false
    });
    expect(sample.candidates[0].coverage).toBeCloseTo(0.45, 2);
    expect(sample.backgroundCoverage).toBe(0);
    expect(sample.isEmpty).toBe(false);
  });

  test("keeps fully transparent photo cells empty", () => {
    const sample = samplePhotoCell(
      repeat({ r: 255, g: 0, b: 255, a: 0, weight: 1.2 }, 16)
    );

    expect(sample.candidates).toEqual([]);
    expect(sample.isEmpty).toBe(true);
  });
});

describe("image processing", () => {
  test("extracts a rectangular grid from rasterized source pixels", () => {
    installRasterCanvas();
    const image = rasterImage(2, 1, (x) =>
      x === 0 ? [255, 0, 0] : [0, 0, 255]
    );
    const result = process(image, { width: 2, height: 1 });

    expect(result.samples).toHaveLength(1);
    expect(result.samples[0]).toHaveLength(2);
    expect(topRgb(result, 0, 0)).toEqual({ r: 255, g: 0, b: 0 });
    expect(topRgb(result, 1, 0)).toEqual({ r: 0, g: 0, b: 255 });
  });

  test("keeps actual contain padding transparent on the cleared canvas", () => {
    const { clearRect, fillRect, drawImage } = installRasterCanvas();
    const result = process(rasterImage(1, 1, () => [120, 120, 120]), {
      width: 1,
      height: 3,
      cropMode: "contain"
    });

    expect(clearRect).toHaveBeenCalledWith(0, 0, 10, 30);
    expect(fillRect).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 10, 10, 10);
    expect(result.background.mask).toEqual([[true], [false], [true]]);
    expect(result.samples[0][0].isEmpty).toBe(true);
    expect(topRgb(result, 0, 1)).toEqual({ r: 120, g: 120, b: 120 });
    expect(result.samples[2][0].isEmpty).toBe(true);
  });

  test("rasterizes cover and stretch with distinct geometry", () => {
    const source = rasterImage(4, 1, (x) => [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 0]
    ][x] as [number, number, number]);
    const coverCanvas = installRasterCanvas();
    const cover = process(source, {
      width: 2,
      height: 2,
      cropMode: "cover"
    });

    expect(coverCanvas.drawImage).toHaveBeenCalledWith(
      expect.anything(),
      -30,
      0,
      80,
      20
    );
    expect(topRgb(cover, 0, 0)).toEqual({ r: 0, g: 255, b: 0 });
    expect(topRgb(cover, 1, 0)).toEqual({ r: 0, g: 0, b: 255 });

    vi.unstubAllGlobals();
    const stretchCanvas = installRasterCanvas();
    const stretch = process(source, {
      width: 2,
      height: 2,
      cropMode: "stretch"
    });

    expect(stretchCanvas.drawImage).toHaveBeenCalledWith(
      expect.anything(),
      0,
      0,
      20,
      20
    );
    expect(topRgb(stretch, 0, 0)).toEqual({ r: 126, g: 129, b: 0 });
    expect(topRgb(stretch, 1, 0)).toEqual({ r: 129, g: 129, b: 126 });
  });

  test("applies the same analyzed mask in cartoon and photo modes", () => {
    const image = rasterImage(1, 1, () => [200, 200, 200]);
    installRasterCanvas();
    const cartoon = process(image, {
      width: 2,
      height: 2,
      imageMode: "cartoon",
      backgroundMode: "empty"
    });

    vi.unstubAllGlobals();
    installRasterCanvas();
    const photo = process(image, {
      width: 2,
      height: 2,
      imageMode: "photo",
      backgroundMode: "empty"
    });

    expect(cartoon.background.mask).toEqual(photo.background.mask);
    expect(cartoon.background.backgroundCells).toBe(4);
    expect(photo.background.backgroundCells).toBe(4);
    expect(cartoon.samples.flat().every((sample) => sample.isEmpty)).toBe(true);
    expect(photo.samples.flat().every((sample) => sample.isEmpty)).toBe(true);
  });

  test("forwards tolerance into an observable mask boundary", () => {
    const image = rasterImage(5, 5, (x, y) => {
      if ((y === 0 && (x === 1 || x === 3)) || (x === 2 && y === 1)) {
        return [0, 0, 0];
      }

      return x === 2 && y === 0 ? [180, 180, 180] : [200, 200, 200];
    });
    installRasterCanvas();
    const conservative = process(image, {
      width: 5,
      height: 5,
      imageMode: "cartoon",
      backgroundTolerance: "conservative"
    });

    vi.unstubAllGlobals();
    installRasterCanvas();
    const broad = process(image, {
      width: 5,
      height: 5,
      imageMode: "cartoon",
      backgroundTolerance: "broad"
    });

    expect(conservative.background.mask[0][2]).toBe(false);
    expect(broad.background.mask[0][2]).toBe(true);
    expect(broad.background.backgroundCells).toBe(
      conservative.background.backgroundCells + 1
    );
  });

  test.each([
    ["preserve", { r: 200, g: 200, b: 200 }, false, false],
    ["empty", undefined, true, false],
    ["white-beads", { r: 255, g: 255, b: 255 }, false, true],
    ["color", { r: 38, g: 160, b: 120 }, false, true]
  ] as const)(
    "integrates %s mode after analysis",
    (backgroundMode, expectedRgb, expectedEmpty, expectedProtected) => {
      installRasterCanvas();
      const result = process(rasterImage(1, 1, () => [200, 200, 200]), {
        width: 2,
        height: 1,
        backgroundMode,
        backgroundColor: "#26a078"
      });

      expect(result.background.mask).toEqual([[true, true]]);
      expect(result.samples[0][0].isEmpty).toBe(expectedEmpty);
      expect(topRgb(result, 0, 0)).toEqual(expectedRgb);
      expect(result.samples[0][0].candidates[0]?.protected ?? false).toBe(
        expectedProtected
      );
    }
  );

  test("processes one cell into only retained sample and feature values", () => {
    const raw = [
      { r: 240, g: 30, b: 40, a: 255, weight: 1.2 },
      { r: 255, g: 255, b: 255, a: 0, weight: 1 }
    ];
    const before = raw.map((pixel) => ({ ...pixel }));
    const result = processCellSamples(raw, "photo");

    expect(Object.keys(result).sort()).toEqual(["feature", "sample"]);
    expect(result).not.toHaveProperty("rawSamples");
    expect(result.sample.candidates[0].rgb).toEqual({ r: 240, g: 30, b: 40 });
    expect(result.feature.transparentCoverage).toBeCloseTo(1 / 2.2, 6);
    expect(raw).toEqual(before);
  });
});
