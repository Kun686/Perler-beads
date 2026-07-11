/// <reference types="vite/client" />
import backgroundSource from "../components/BackgroundSettings.tsx?raw";
import settingsPanelSource from "../components/SettingsPanel.tsx?raw";
import { describe, expect, test } from "vitest";
import packageJson from "../../package.json";

describe("project setup", () => {
  test("runs vitest", () => {
    expect(true).toBe(true);
  });

  test("typechecks both TypeScript projects explicitly", () => {
    expect(packageJson.scripts.typecheck).toBe(
      "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit"
    );
  });

  test("defines explainable four-mode background controls", () => {
    expect(backgroundSource).toContain("保留原背景");
    expect(backgroundSource).toContain("背景留空");
    expect(backgroundSource).toContain("填充白豆");
    expect(backgroundSource).toContain("指定豆色");
    expect(backgroundSource).toContain("最终豆色");
    expect(backgroundSource).toContain("未修改原图背景");
    expect(backgroundSource).toContain("上传图片后显示背景识别结果");
    expect(backgroundSource).toContain(
      "识别背景 ${analysis.backgroundCells} 格 · 保留主体 ${analysis.foregroundCells} 格"
    );
    expect(backgroundSource).toContain("背景较复杂，建议使用保守识别或保留原背景");
    expect(backgroundSource).toContain("role=\"radiogroup\"");
    expect(backgroundSource).toContain("role=\"radio\"");
    expect(backgroundSource).toContain("aria-checked");
    expect(backgroundSource).toContain('value: "preserve"');
    expect(backgroundSource).toContain('value: "empty"');
    expect(backgroundSource).toContain('value: "white-beads"');
    expect(backgroundSource).toContain('value: "color"');
    expect(backgroundSource).toContain('mode !== "preserve"');
    expect(backgroundSource).toContain('mode === "color"');
    expect(backgroundSource).toContain('type="color"');
    expect(backgroundSource).toContain("保守");
    expect(backgroundSource).toContain("标准");
    expect(backgroundSource).toContain("宽泛");
    expect(backgroundSource).toContain("最终豆色 {mappedColor.code} · {mappedColor.hex}");
    expect(settingsPanelSource).toContain("BackgroundSettings");
    expect(settingsPanelSource).not.toContain("const backgroundModes");
  });

  test("keeps settings in the approved workbench workflow", () => {
    const imageMode = settingsPanelSource.indexOf('id="mode-title"');
    const background = settingsPanelSource.indexOf("<BackgroundSettings");
    const size = settingsPanelSource.indexOf('id="size-title"');
    const colorDetail = settingsPanelSource.indexOf('id="detail-title"');
    const advanced = settingsPanelSource.indexOf('<details className="advanced-settings">');

    expect([imageMode, background, size, colorDetail, advanced]).toEqual(
      [...[imageMode, background, size, colorDetail, advanced]].sort((a, b) => a - b)
    );
    expect(settingsPanelSource).not.toContain("参数修改会自动更新图纸");
  });
});
