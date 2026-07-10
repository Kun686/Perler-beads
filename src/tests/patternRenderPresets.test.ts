import { describe, expect, test } from "vitest";
import {
  createPngRenderOptions,
  createPreviewRenderOptions
} from "../lib/export/patternRenderPresets";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";

describe("pattern render presets", () => {
  test("exports a printable grid with color codes and no board labels", () => {
    expect(createPngRenderOptions(DEFAULT_GENERATOR_SETTINGS)).toMatchObject({
      cellSize: 22,
      showGrid: true,
      showColorCode: true,
      showBoardLines: true,
      showBoardLabels: false
    });
  });

  test("keeps the effect preview free of board guides and labels", () => {
    expect(
      createPreviewRenderOptions({
        cellSize: 10,
        mode: "overview",
        showGrid: true,
        showColorCode: false,
        visibleColorId: null
      })
    ).toMatchObject({
      showBoardLines: false,
      showBoardLabels: false
    });
  });

  test("shows board guides without B1/B2 labels in the production grid preview", () => {
    expect(
      createPreviewRenderOptions({
        cellSize: 14,
        mode: "grid",
        showGrid: true,
        showColorCode: true,
        visibleColorId: null
      })
    ).toMatchObject({
      showBoardLines: true,
      showBoardLabels: false
    });
  });
});
