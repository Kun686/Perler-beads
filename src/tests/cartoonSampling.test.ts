import { afterEach, describe, expect, test, vi } from "vitest";
import {
  sampleCartoonCell,
  samplePhotoCell
} from "../lib/image/cartoonSampling";
import { processImageToSamples } from "../lib/image/resizeImageToGrid";
import type { RgbaSample } from "../types/processing";

function repeat(color: RgbaSample, count: number): RgbaSample[] {
  return Array.from({ length: count }, () => color);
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

  test("protects a small saturated yellow detail from brown edge pixels", () => {
    const sample = sampleCartoonCell([
      ...repeat({ r: 255, g: 210, b: 28 }, 16),
      ...repeat({ r: 122, g: 82, b: 48 }, 6),
      ...repeat({ r: 0, g: 0, b: 0 }, 8),
      ...repeat({ r: 255, g: 255, b: 255 }, 70)
    ]);

    expect(sample.candidates[0].kind).toBe("color");
    expect(sample.candidates[0].rgb.r).toBeGreaterThan(230);
    expect(sample.candidates[0].rgb.g).toBeGreaterThan(180);
    expect(sample.candidates[0].rgb.b).toBeLessThan(80);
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
  test("draws onto a cleared transparent oversampling canvas and returns samples with analysis", () => {
    const data = new Uint8ClampedArray(10 * 10 * 4);

    for (let index = 0; index < data.length; index += 4) {
      data[index] = 30;
      data[index + 1] = 120;
      data[index + 2] = 210;
      data[index + 3] = 127;
    }

    const clearRect = vi.fn();
    const fillRect = vi.fn();
    const drawImage = vi.fn();
    const context = {
      clearRect,
      fillRect,
      drawImage,
      getImageData: vi.fn(() => ({ data, width: 10, height: 10 })),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: "low"
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context)
    };

    vi.stubGlobal("document", {
      createElement: vi.fn(() => canvas)
    });

    const result = processImageToSamples(
      { naturalWidth: 2, naturalHeight: 1 } as HTMLImageElement,
      {
        width: 1,
        height: 1,
        cropMode: "contain",
        imageMode: "photo",
        backgroundMode: "preserve",
        backgroundColor: "#ffffff",
        backgroundTolerance: "balanced"
      }
    );

    expect(canvas).toMatchObject({ width: 10, height: 10 });
    expect(clearRect).toHaveBeenCalledWith(0, 0, 10, 10);
    expect(fillRect).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      0,
      2.5,
      10,
      5
    );
    expect(result.samples[0][0].candidates[0]).toMatchObject({
      kind: "color",
      rgb: { r: 30, g: 120, b: 210 }
    });
    expect(result.samples[0][0].candidates[0].coverage).toBeCloseTo(127 / 255, 4);
    expect(result.background).toMatchObject({
      mask: [[true]],
      backgroundCells: 1,
      foregroundCells: 0
    });
  });
});
