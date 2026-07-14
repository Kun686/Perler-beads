import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TestRenderer from "react-test-renderer";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ColorStatsTable } from "../components/ColorStatsTable";
import type { BeadPattern } from "../types/pattern";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => {
  suppressRendererDeprecation();
});

describe("ColorStatsTable presentation", () => {
  test("shows board count, split, bead swatches, and current brush context", () => {
    const nextPattern = pattern();
    const markup = renderToStaticMarkup(
      <ColorStatsTable
        pattern={nextPattern}
        availableColors={nextPattern.palette}
        selectedColorId="black"
        brushColorId="black"
        onColorSelect={vi.fn()}
        onReplaceColor={vi.fn()}
      />
    );

    expect(markup).toContain("板子数量");
    expect(markup).toContain(">4<");
    expect(markup).toContain("分板");
    expect(markup).toContain("2 × 2");
    expect(markup).toContain("bead-swatch");
    expect(markup).toContain("#000000 · 当前画笔");
    expect(markup).toContain("selected-color-row");
    expect(markup).toContain("brush-color-row");
    expect(markup).toContain('aria-label="替换 H7"');
  });

  test("opens replacement choices without offering the source color and closes after replacement", async () => {
    const onReplaceColor = vi.fn();
    const renderer = await renderTable({ onReplaceColor });
    const replaceButton = renderer.root.findByProps({ "aria-label": "替换 H7" });

    await act(async () => replaceButton.props.onClick());

    const select = renderer.root.findByType("select");
    expect(select.findAllByType("option").map((option) => option.props.value))
      .toEqual(["", "red"]);

    await act(async () => select.props.onChange({ target: { value: "red" } }));

    expect(onReplaceColor).toHaveBeenCalledWith("black", "red");
    expect(renderer.root.findAllByType("select")).toHaveLength(0);
  });
});

async function renderTable({
  onReplaceColor = vi.fn()
}: { onReplaceColor?: (sourceColorId: string, targetColorId: string) => void } = {}) {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <ColorStatsTable
        pattern={pattern()}
        availableColors={pattern().palette}
        selectedColorId="black"
        brushColorId="black"
        onColorSelect={vi.fn()}
        onReplaceColor={onReplaceColor}
      />
    );
  });
  return renderer;
}

function pattern(): BeadPattern {
  const black = {
    id: "black", code: "H7", name: "Black", hex: "#000000", rgb: { r: 0, g: 0, b: 0 }
  };
  const red = {
    id: "red", code: "H1", name: "Red", hex: "#EF5A3B", rgb: { r: 239, g: 90, b: 59 }
  };
  return {
    width: 58,
    height: 58,
    cells: [],
    palette: [black, red],
    colorCounts: { black: 3000, red: 0 },
    canvasCells: 3364,
    emptyCells: 364,
    totalBeads: 3000,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}
