import { act, createElement } from "react";
import TestRenderer, { type ReactTestInstance } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "../app/App";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";

const appMocks = vi.hoisted(() => ({
  processImageToSamples: vi.fn(),
  generatePatternFromSamples: vi.fn(),
  openFilePicker: vi.fn()
}));

vi.mock("../components/ColorStatsTable", () => ({
  ColorStatsTable: (props: unknown) => testHost("color-stats-probe", props)
}));
vi.mock("../components/ErrorMessage", () => ({
  ErrorMessage: (props: unknown) => testHost("error-message-probe", props)
}));
vi.mock("../components/ExportPanel", () => ({
  ExportPanel: (props: unknown) => testHost("export-panel-probe", props)
}));
vi.mock("../components/ImageUploader", async () => {
  const { createElement, forwardRef, useImperativeHandle } = await import("react");

  return {
    ImageUploader: forwardRef(function ImageUploaderProbe(props: object, ref) {
      useImperativeHandle(ref, () => ({ openFilePicker: appMocks.openFilePicker }));
      return createElement("image-uploader-probe", props);
    })
  };
});
vi.mock("../components/PatternPreview", () => ({
  PatternPreview: (props: unknown) => testHost("pattern-preview-probe", props)
}));
vi.mock("../components/SettingsPanel", () => ({
  SettingsPanel: (props: unknown) => testHost("settings-panel-probe", props)
}));
vi.mock("../lib/image/resizeImageToGrid", () => ({
  processImageToSamples: appMocks.processImageToSamples
}));
vi.mock("../lib/beads/generatePattern", () => ({
  generatePatternFromSamples: appMocks.generatePatternFromSamples
}));

let frames: FrameRequestCallback[];
let renderer: TestRenderer.ReactTestRenderer;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => {
  frames = [];
  appMocks.processImageToSamples.mockReset().mockReturnValue({
    samples: [],
    background: {
      mask: [[false]],
      detectedColor: { r: 255, g: 255, b: 255 },
      confidence: 1,
      backgroundCells: 0,
      foregroundCells: 1
    }
  });
  appMocks.generatePatternFromSamples.mockReset();
  appMocks.openFilePicker.mockReset();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  suppressRendererDeprecation();
});

afterEach(async () => {
  if (renderer) {
    await act(async () => renderer.unmount());
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("App generated-output safety", () => {
  test("keeps upload errors beside the uploader and generation errors in the canvas", async () => {
    await act(async () => {
      renderer = TestRenderer.create(createElement(App));
    });

    await act(async () => imageUploader().props.onError("upload failed"));

    expect(regionErrorMessages("settings-rail")).toContain("upload failed");
    expect(regionErrorMessages("canvas-workspace")).not.toContain("upload failed");

    appMocks.processImageToSamples.mockImplementationOnce(() => {
      throw new Error("generation failed");
    });
    await act(async () => {
      imageUploader().props.onLoaded(
        new File(["image"], "source.png", { type: "image/png" }),
        { naturalWidth: 100, naturalHeight: 100 } as HTMLImageElement,
        "blob:source"
      );
    });

    expect(regionErrorMessages("settings-rail")).not.toContain("upload failed");
    await flushNextFrame();
    expect(regionErrorMessages("settings-rail")).not.toContain("generation failed");
    expect(regionErrorMessages("canvas-workspace")).toContain("generation failed");
  });

  test("wires the preview image action to the uploader's existing file input", async () => {
    await act(async () => {
      renderer = TestRenderer.create(createElement(App));
    });

    expect(patternPreview().props.onSelectImage).toBeTypeOf("function");
    await act(async () => patternPreview().props.onSelectImage());
    expect(appMocks.openFilePicker).toHaveBeenCalledOnce();
  });

  test("invalid uploaded-image settings clear generated and selected state", async () => {
    appMocks.generatePatternFromSamples.mockReturnValue(pattern("first"));
    await mountAppWithGeneratedPattern();

    await act(async () => colorStats().props.onColorSelect("first"));
    expect(colorStats().props.selectedColorId).toBe("first");

    const currentSettings = settingsPanel().props.settings as GeneratorSettings;
    await act(async () => settingsPanel().props.onChange({ ...currentSettings, width: 0 }));

    expect(patternPreview().props.pattern).toBeNull();
    expect(patternPreview().props.isGenerating).toBe(false);
    expect(settingsPanel().props.backgroundAnalysis).toBeNull();
    expect(colorStats().props.selectedColorId).toBeNull();
    expect(exportPanel().props.pattern).toBeNull();
  });

  test("a generation error clears the previous pattern", async () => {
    appMocks.generatePatternFromSamples.mockReturnValue(pattern("first"));
    await mountAppWithGeneratedPattern();

    appMocks.processImageToSamples.mockImplementationOnce(() => {
      throw new Error("generation failed");
    });
    const currentSettings = settingsPanel().props.settings as GeneratorSettings;
    await act(async () =>
      settingsPanel().props.onChange({ ...currentSettings, width: currentSettings.width + 1 })
    );
    await flushNextFrame();

    expect(patternPreview().props.pattern).toBeNull();
    expect(exportPanel().props.pattern).toBeNull();
    expect(errorMessages().map((node) => node.props.message)).toContain("generation failed");
  });

  test("returning from invalid to valid settings automatically generates a fresh pattern", async () => {
    appMocks.generatePatternFromSamples
      .mockReturnValueOnce(pattern("first"))
      .mockReturnValueOnce(pattern("fresh"));
    await mountAppWithGeneratedPattern();

    const currentSettings = settingsPanel().props.settings as GeneratorSettings;
    await act(async () => settingsPanel().props.onChange({ ...currentSettings, width: 0 }));
    expect(frames).toHaveLength(0);

    await act(async () => settingsPanel().props.onChange({ ...currentSettings, width: 20 }));
    expect(patternPreview().props.isGenerating).toBe(true);
    expect(frames).toHaveLength(1);
    await flushNextFrame();

    expect(patternPreview().props.pattern.palette[0].id).toBe("fresh");
    expect(appMocks.generatePatternFromSamples).toHaveBeenCalledTimes(2);
  });

  test("keeps live stroke segments in one grouped undo entry", async () => {
    appMocks.generatePatternFromSamples.mockReturnValue(editablePattern());
    await mountAppWithGeneratedPattern();

    await act(async () => {
      patternPreview().props.onCellAction([{ x: 1, y: 0 }], "paint", 41);
    });
    expect(patternPreview().props.pattern.totalBeads).toBe(2);

    await act(async () => {
      patternPreview().props.onCellAction([{ x: 2, y: 0 }], "paint", 41);
      patternPreview().props.onStrokeEnd(41);
    });
    expect(patternPreview().props.pattern.totalBeads).toBe(3);
    expect(patternPreview().props.canUndo).toBe(true);

    await act(async () => patternPreview().props.onUndo());

    expect(patternPreview().props.pattern.totalBeads).toBe(1);
    expect(patternPreview().props.pattern.cells[0][1].isEmpty).toBe(true);
    expect(patternPreview().props.pattern.cells[0][2].isEmpty).toBe(true);
  });
});

async function mountAppWithGeneratedPattern(): Promise<void> {
  await act(async () => {
    renderer = TestRenderer.create(createElement(App));
  });

  await act(async () => {
    imageUploader().props.onLoaded(
      new File(["image"], "source.png", { type: "image/png" }),
      { naturalWidth: 100, naturalHeight: 100 } as HTMLImageElement,
      "blob:source"
    );
  });
  await flushNextFrame();
}

async function flushNextFrame(): Promise<void> {
  const callback = frames.shift();
  expect(callback).toBeTypeOf("function");
  await act(async () => callback?.(0));
}

function imageUploader(): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "image-uploader-probe");
}

function settingsPanel(): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "settings-panel-probe");
}

function patternPreview(): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "pattern-preview-probe");
}

function colorStats(): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "color-stats-probe");
}

function exportPanel(): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "export-panel-probe");
}

function errorMessages(): ReactTestInstance[] {
  return renderer.root.findAll((node) => (node.type as unknown) === "error-message-probe");
}

function regionErrorMessages(className: string): Array<string | null> {
  const region = renderer.root.find((node) =>
    typeof node.props.className === "string" && node.props.className.split(/\s+/).includes(className)
  );
  return region
    .findAll((node) => (node.type as unknown) === "error-message-probe")
    .map((node) => node.props.message as string | null);
}

function pattern(id: string): BeadPattern {
  const color = {
    id,
    code: id,
    name: id,
    hex: "#ff0000",
    rgb: { r: 255, g: 0, b: 0 }
  };
  return {
    width: 1,
    height: 1,
    cells: [[{ x: 0, y: 0, colorId: id, code: id, hex: color.hex }]],
    palette: [color],
    colorCounts: { [id]: 1 },
    canvasCells: 1,
    emptyCells: 0,
    totalBeads: 1,
    board: { width: 29, height: 29, columns: 1, rows: 1, total: 1 }
  };
}

function editablePattern(): BeadPattern {
  const base = pattern("red");
  const empty = (x: number) => ({
    x, y: 0, colorId: "__empty__", code: "", hex: "#FFFFFF", isEmpty: true
  });

  return {
    ...base,
    width: 3,
    cells: [[base.cells[0][0], empty(1), empty(2)]],
    canvasCells: 3,
    emptyCells: 2,
    totalBeads: 1
  };
}

function testHost(type: string, props: unknown) {
  return createElement(type, props as object);
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") {
      return;
    }
    original(...args);
  });
}
