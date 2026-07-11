import { act } from "react";
import TestRenderer from "react-test-renderer";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ExportPanel } from "../components/ExportPanel";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";
import type { BeadPattern } from "../types/pattern";

const exportMocks = vi.hoisted(() => ({ downloadPatternPng: vi.fn() }));
vi.mock("../lib/export/exportPng", () => ({ downloadPatternPng: exportMocks.downloadPatternPng }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
beforeEach(() => {
  exportMocks.downloadPatternPng.mockReset();
  suppressRendererDeprecation();
});

describe("ExportPanel", () => {
  test("awaits PNG export and disables duplicate clicks", async () => {
    const pending = deferred<void>();
    exportMocks.downloadPatternPng.mockReturnValue(pending.promise);
    const renderer = await renderPanel();
    const pngButton = renderer.root.findAllByType("button")[0];

    let first!: Promise<void>;
    await act(async () => {
      first = pngButton.props.onClick();
      pngButton.props.onClick();
      await Promise.resolve();
    });

    expect(pngButton.props.disabled).toBe(true);
    await act(async () => {
      pending.resolve();
      await first;
    });

    expect(exportMocks.downloadPatternPng).toHaveBeenCalledOnce();
    expect(pngButton.props.disabled).toBe(false);
  });

  test("renders a local accessible error when PNG export fails", async () => {
    exportMocks.downloadPatternPng.mockRejectedValue(new Error("PNG 导出失败，请重试。"));
    const renderer = await renderPanel();
    const pngButton = renderer.root.findAllByType("button")[0];

    await act(async () => pngButton.props.onClick());

    const alert = renderer.root.findByProps({ role: "alert" });
    expect(alert.children.join("")).toContain("PNG 导出失败，请重试。");
  });
});

async function renderPanel() {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <ExportPanel pattern={pattern()} settings={DEFAULT_GENERATOR_SETTINGS} />
    );
  });
  return renderer;
}

function pattern(): BeadPattern {
  return {
    width: 1, height: 1, cells: [], palette: [], colorCounts: {},
    canvasCells: 1, emptyCells: 0, totalBeads: 0,
    board: { width: 1, height: 1, columns: 1, rows: 1, total: 1 }
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => { resolve = nextResolve; });
  return { promise, resolve };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}
