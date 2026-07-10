import { describe, expect, test } from "vitest";
import {
  applyConnectedBackgroundMode,
  markConnectedBackgroundEmpty,
  sampleCartoonCell
} from "../lib/image/cartoonSampling";
import type { RgbaSample } from "../types/processing";

const defaults = {
  backgroundColor: { r: 255, g: 255, b: 255 },
  detectedBackgroundColor: { r: 250, g: 249, b: 247 },
  removeBackground: false
};

function repeat(color: RgbaSample, count: number): RgbaSample[] {
  return Array.from({ length: count }, () => color);
}

describe("cartoon cell sampling", () => {
  test("prefers a covered black line over gray antialiasing", () => {
    const sample = sampleCartoonCell(
      [
        ...repeat({ r: 0, g: 0, b: 0 }, 24),
        ...repeat({ r: 115, g: 115, b: 115 }, 12),
        ...repeat({ r: 255, g: 255, b: 255 }, 64)
      ],
      defaults
    );

    expect(sample.candidates[0].kind).toBe("outline");
    expect(sample.candidates[0].rgb).toEqual({ r: 0, g: 0, b: 0 });
    expect(sample.edgeCoverage).toBeCloseTo(0.36, 2);
  });

  test("protects a small saturated yellow detail from brown edge pixels", () => {
    const sample = sampleCartoonCell(
      [
        ...repeat({ r: 255, g: 210, b: 28 }, 16),
        ...repeat({ r: 122, g: 82, b: 48 }, 6),
        ...repeat({ r: 0, g: 0, b: 0 }, 8),
        ...repeat({ r: 255, g: 255, b: 255 }, 70)
      ],
      defaults
    );

    expect(sample.candidates[0].kind).toBe("color");
    expect(sample.candidates[0].rgb.r).toBeGreaterThan(230);
    expect(sample.candidates[0].rgb.g).toBeGreaterThan(180);
    expect(sample.candidates[0].rgb.b).toBeLessThan(80);
  });

  test("marks a detected background cell as empty when requested", () => {
    const sample = sampleCartoonCell(
      repeat({ r: 249, g: 248, b: 246 }, 100),
      { ...defaults, removeBackground: true }
    );

    expect(sample.isEmpty).toBe(true);
    expect(sample.backgroundCoverage).toBeGreaterThan(0.95);
  });

  test("clusters nearby red fill shades into one candidate", () => {
    const sample = sampleCartoonCell(
      [
        ...repeat({ r: 246, g: 31, b: 53 }, 32),
        ...repeat({ r: 235, g: 38, b: 58 }, 18),
        ...repeat({ r: 255, g: 255, b: 255 }, 50)
      ],
      defaults
    );

    expect(sample.candidates.filter((candidate) => candidate.kind === "color")).toHaveLength(1);
    expect(sample.candidates[0].coverage).toBeCloseTo(0.5, 1);
  });

  test("removes only edge-connected background and preserves enclosed white", () => {
    const background = sampleCartoonCell(repeat({ r: 249, g: 248, b: 246 }, 100), {
      ...defaults,
      removeBackground: true
    });
    const outline = sampleCartoonCell(repeat({ r: 0, g: 0, b: 0 }, 100), {
      ...defaults,
      removeBackground: true
    });
    const samples = Array.from({ length: 7 }, () =>
      Array.from({ length: 7 }, () => ({ ...background }))
    );

    for (let index = 2; index <= 4; index += 1) {
      samples[2][index] = outline;
      samples[4][index] = outline;
      samples[index][2] = outline;
      samples[index][4] = outline;
    }

    const result = markConnectedBackgroundEmpty(samples);

    expect(result[0][0].isEmpty).toBe(true);
    expect(result[3][3].isEmpty).toBe(false);
    expect(result[2][3].isEmpty).toBe(false);
  });

  test("recolors only edge-connected background and preserves enclosed white", () => {
    const background = sampleCartoonCell(repeat({ r: 249, g: 248, b: 246 }, 100), defaults);
    const outline = sampleCartoonCell(repeat({ r: 0, g: 0, b: 0 }, 100), defaults);
    const samples = Array.from({ length: 7 }, () =>
      Array.from({ length: 7 }, () => ({ ...background }))
    );

    for (let index = 2; index <= 4; index += 1) {
      samples[2][index] = outline;
      samples[4][index] = outline;
      samples[index][2] = outline;
      samples[index][4] = outline;
    }

    const result = applyConnectedBackgroundMode(samples, "color", { r: 38, g: 160, b: 120 });

    expect(result[0][0].candidates[0].rgb).toEqual({ r: 38, g: 160, b: 120 });
    expect(result[3][3].candidates[0].rgb).toEqual({ r: 255, g: 255, b: 255 });
    expect(result[3][3].isEmpty).toBe(false);
  });
});
