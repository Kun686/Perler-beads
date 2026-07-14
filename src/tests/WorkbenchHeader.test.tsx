import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { WorkbenchHeader } from "../components/WorkbenchHeader";
import type { BeadPattern } from "../types/pattern";

describe("WorkbenchHeader", () => {
  test("shows file, pattern metadata, local privacy, and five bead dots", () => {
    const markup = renderToStaticMarkup(
      <WorkbenchHeader fileName="hello-kitty.png" pattern={pattern()} isGenerating={false} />
    );

    expect(markup).toContain("拼豆工作台");
    expect(markup).toContain("hello-kitty.png");
    expect(markup).toContain("58 x 58 · 6 色");
    expect(markup).toContain("自动更新完成");
    expect(markup).toContain("图片仅在本地处理");
    expect(markup.match(/bead-mark-dot/g)).toHaveLength(5);
  });

  test("uses truthful waiting and updating states", () => {
    const waiting = renderToStaticMarkup(
      <WorkbenchHeader fileName={null} pattern={null} isGenerating={false} />
    );
    const updating = renderToStaticMarkup(
      <WorkbenchHeader fileName="source.png" pattern={pattern()} isGenerating />
    );

    expect(waiting).toContain("等待上传图片");
    expect(waiting).not.toContain("自动更新完成");
    expect(updating).toContain("正在更新图纸");
  });
});

function pattern(): BeadPattern {
  return {
    width: 58,
    height: 58,
    cells: [],
    palette: Array.from({ length: 6 }, (_, index) => ({
      id: `c${index}`,
      code: `C${index}`,
      name: `Color ${index}`,
      hex: "#000000",
      rgb: { r: 0, g: 0, b: 0 }
    })),
    colorCounts: {},
    canvasCells: 3364,
    emptyCells: 0,
    totalBeads: 3364,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}
