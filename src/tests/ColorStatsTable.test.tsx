import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { ColorStatsTable } from "../components/ColorStatsTable";
import type { BeadPattern } from "../types/pattern";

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
    expect(markup).toContain('aria-label="替换 H7"');
  });
});

function pattern(): BeadPattern {
  const black = {
    id: "black", code: "H7", name: "Black", hex: "#000000", rgb: { r: 0, g: 0, b: 0 }
  };
  return {
    width: 58,
    height: 58,
    cells: [],
    palette: [black],
    colorCounts: { black: 3000 },
    canvasCells: 3364,
    emptyCells: 364,
    totalBeads: 3000,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}
