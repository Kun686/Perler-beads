import { describe, expect, test } from "vitest";
import {
  DEFAULT_GENERATOR_SETTINGS,
  getMaxColorsForDetail
} from "../lib/settings/generatorPresets";

describe("generator presets", () => {
  test("defaults to cartoon standard mode", () => {
    expect(DEFAULT_GENERATOR_SETTINGS.imageMode).toBe("cartoon");
    expect(DEFAULT_GENERATOR_SETTINGS.colorDetail).toBe("standard");
    expect(DEFAULT_GENERATOR_SETTINGS.maxColors).toBe(16);
  });

  test("maps color detail labels to stable maximums", () => {
    expect(getMaxColorsForDetail("simple")).toBe(8);
    expect(getMaxColorsForDetail("standard")).toBe(16);
    expect(getMaxColorsForDetail("rich")).toBe(32);
    expect(getMaxColorsForDetail("rich", "photo")).toBe(64);
  });

  test("uses white beads instead of silently removing the background", () => {
    expect(DEFAULT_GENERATOR_SETTINGS.backgroundMode).toBe("white-beads");
  });

  test("uses the balanced unified background defaults", () => {
    expect(DEFAULT_GENERATOR_SETTINGS.backgroundMode).toBe("white-beads");
    expect(DEFAULT_GENERATOR_SETTINGS.backgroundTolerance).toBe("balanced");
    expect("removeBackground" in DEFAULT_GENERATOR_SETTINGS).toBe(false);
  });

  test("does not retain settings ignored by the active pipeline", () => {
    expect("dithering" in DEFAULT_GENERATOR_SETTINGS).toBe(false);
    expect("colorMergeThreshold" in DEFAULT_GENERATOR_SETTINGS).toBe(false);
    expect("samplingMode" in DEFAULT_GENERATOR_SETTINGS).toBe(false);
  });
});
