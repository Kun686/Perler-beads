import { afterEach, describe, expect, test, vi } from "vitest";
import type { BeadPattern } from "../types/pattern";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";

const renderMocks = vi.hoisted(() => ({ renderPatternToCanvas: vi.fn() }));

vi.mock("../lib/export/renderPatternCanvas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/export/renderPatternCanvas")>()),
  renderPatternToCanvas: renderMocks.renderPatternToCanvas
}));

import { downloadPatternPng } from "../lib/export/exportPng";

afterEach(() => vi.restoreAllMocks());

describe("downloadPatternPng", () => {
  test("rejects when the browser returns a null PNG blob", async () => {
    installDocument((callback) => callback(null));

    await expect(downloadPatternPng(pattern(), DEFAULT_GENERATOR_SETTINGS)).rejects.toThrow(/PNG.*失败/);
  });

  test("revokes the object URL after a successful download", async () => {
    const blob = new Blob(["png"], { type: "image/png" });
    const { link } = installDocument((callback) => callback(blob));
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:pattern");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    await downloadPatternPng(pattern(), DEFAULT_GENERATOR_SETTINGS);

    expect(link.click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith("blob:pattern");
  });

  test("passes printable color codes without board labels to PNG rendering", async () => {
    installDocument((callback) => callback(new Blob(["png"], { type: "image/png" })));
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:pattern");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const nextPattern = pattern();

    await downloadPatternPng(nextPattern, DEFAULT_GENERATOR_SETTINGS);

    expect(renderMocks.renderPatternToCanvas).toHaveBeenLastCalledWith(
      expect.anything(),
      nextPattern,
      expect.objectContaining({
        showGrid: true,
        showColorCode: true,
        showBoardLines: true,
        showBoardLabels: false
      })
    );
  });

  test("turns synchronous render failures into Promise rejections", async () => {
    installDocument((callback) => callback(new Blob()));
    renderMocks.renderPatternToCanvas.mockImplementationOnce(() => {
      throw new Error("Canvas 分配失败，请减小图纸尺寸。");
    });

    await expect(downloadPatternPng(pattern(), DEFAULT_GENERATOR_SETTINGS)).rejects.toThrow(/Canvas 分配失败/);
  });
});

function installDocument(toBlobImplementation: (callback: BlobCallback) => void) {
  const link = { click: vi.fn(), href: "", download: "" };
  const canvas = { toBlob: vi.fn((callback: BlobCallback) => toBlobImplementation(callback)) };
  vi.stubGlobal("document", {
    createElement: vi.fn((tag: string) => tag === "canvas" ? canvas : link)
  });
  return { canvas, link };
}

function pattern(): BeadPattern {
  return {
    width: 58, height: 58, cells: [], palette: [], colorCounts: {},
    canvasCells: 3364, emptyCells: 0, totalBeads: 0,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}
