import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import {
  BackgroundSettings,
  getNextBackgroundMode
} from "../components/BackgroundSettings";
import type { BeadColor } from "../types/bead";
import type { BackgroundAnalysis } from "../types/processing";
import type { BackgroundMode, BackgroundTolerance } from "../types/settings";

const analysis: BackgroundAnalysis = {
  mask: [[true]],
  detectedColor: { r: 240, g: 240, b: 240 },
  confidence: 0.8,
  backgroundCells: 42,
  foregroundCells: 16
};

const lowConfidenceAnalysis: BackgroundAnalysis = {
  ...analysis,
  confidence: 0.44
};

const mappedColor: BeadColor = {
  id: "teal",
  code: "T12",
  name: "Teal",
  hex: "#157f83",
  rgb: { r: 21, g: 127, b: 131 }
};

type RenderOptions = {
  mode?: BackgroundMode;
  tolerance?: BackgroundTolerance;
  color?: string;
  analysis?: BackgroundAnalysis | null;
  mappedColor?: BeadColor | null;
};

function renderSettings({
  mode = "empty",
  tolerance = "balanced",
  color = "#1a2b3c",
  analysis: nextAnalysis = analysis,
  mappedColor: nextMappedColor = null
}: RenderOptions = {}): string {
  return renderToStaticMarkup(
    <BackgroundSettings
      mode={mode}
      tolerance={tolerance}
      color={color}
      analysis={nextAnalysis}
      mappedColor={nextMappedColor}
      onChange={() => undefined}
    />
  );
}

describe("BackgroundSettings", () => {
  test("renders one roving radio tab stop for the selected mode", () => {
    const markup = renderSettings({ mode: "white-beads" });

    expect(markup).toContain('role="radiogroup"');
    expect((markup.match(/role="radio"/g) ?? [])).toHaveLength(4);
    expect((markup.match(/aria-checked="true"/g) ?? [])).toHaveLength(1);
    expect((markup.match(/aria-checked="false"/g) ?? [])).toHaveLength(3);
    expect((markup.match(/tabindex="0"/g) ?? [])).toHaveLength(1);
    expect((markup.match(/tabindex="-1"/g) ?? [])).toHaveLength(3);
    expect(markup).toMatch(
      /role="radio"[^>]*aria-checked="true"[^>]*tabindex="0"/
    );
  });

  test("renders tolerance and color controls only in their applicable modes", () => {
    const preserveMarkup = renderSettings({ mode: "preserve" });
    const emptyMarkup = renderSettings({ mode: "empty" });
    const customMarkup = renderSettings({ mode: "color", mappedColor });

    expect(preserveMarkup).not.toContain('aria-label="背景识别范围"');
    expect(preserveMarkup).not.toContain('type="color"');
    expect(emptyMarkup).toContain('aria-label="背景识别范围"');
    expect(emptyMarkup).not.toContain('type="color"');
    expect(emptyMarkup).toContain("保留原背景");
    expect(emptyMarkup).toContain("背景留空");
    expect(emptyMarkup).toContain("填充白豆");
    expect(emptyMarkup).toContain("指定豆色");
    expect(emptyMarkup).toContain("保守");
    expect(emptyMarkup).toContain("标准");
    expect(emptyMarkup).toContain("宽泛");
    expect(customMarkup).toContain('<label for="background-color">最终豆色</label>');
    expect(customMarkup).toContain('type="color"');
    expect(customMarkup).toContain('value="#1a2b3c"');
    expect(customMarkup).toContain("最终豆色 T12 · #157f83");
    expect(customMarkup).toMatch(/style="background-color:#157f83"/);
  });

  test("renders preserve, empty-analysis, and analyzed summaries", () => {
    expect(renderSettings({ mode: "preserve", analysis: lowConfidenceAnalysis })).toContain(
      "未修改原图背景"
    );
    expect(renderSettings({ mode: "empty", analysis: null })).toContain(
      "上传图片后显示背景识别结果"
    );
    expect(renderSettings({ mode: "white-beads" })).toContain("识别背景 42 格 · 保留主体 16 格");
  });

  test("shows low-confidence guidance only for non-preserve modes", () => {
    const warning = "背景较复杂，已自动使用保守识别；必要时请保留原背景";

    expect(renderSettings({ mode: "preserve", analysis: lowConfidenceAnalysis })).not.toContain(
      warning
    );
    expect(renderSettings({ mode: "empty", analysis: null })).not.toContain(warning);
    expect(renderSettings({ mode: "empty", analysis: lowConfidenceAnalysis })).toContain(
      `<p class="background-analysis-warning">${warning}</p>`
    );
    expect(renderSettings({ mode: "empty", analysis })).not.toContain(warning);
  });

  test("navigates all supported arrow keys with wraparound and home/end", () => {
    expect(getNextBackgroundMode("preserve", "ArrowRight")).toBe("empty");
    expect(getNextBackgroundMode("preserve", "ArrowDown")).toBe("empty");
    expect(getNextBackgroundMode("empty", "ArrowLeft")).toBe("preserve");
    expect(getNextBackgroundMode("empty", "ArrowUp")).toBe("preserve");
    expect(getNextBackgroundMode("color", "ArrowRight")).toBe("preserve");
    expect(getNextBackgroundMode("preserve", "ArrowLeft")).toBe("color");
    expect(getNextBackgroundMode("white-beads", "Home")).toBe("preserve");
    expect(getNextBackgroundMode("empty", "End")).toBe("color");
    expect(getNextBackgroundMode("empty", "Enter")).toBeNull();
    expect(getNextBackgroundMode("empty", " ")).toBeNull();
    expect(getNextBackgroundMode("empty", "Tab")).toBeNull();
  });
});
