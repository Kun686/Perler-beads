/// <reference types="vite/client" />
import appSource from "../app/App.tsx?raw";
import backgroundSource from "../components/BackgroundSettings.tsx?raw";
import settingsPanelSource from "../components/SettingsPanel.tsx?raw";
import { describe, expect, test } from "vitest";
import packageJson from "../../package.json";

const nodeFsSpecifier = "node:fs";
const { readFileSync } = await import(/* @vite-ignore */ nodeFsSpecifier) as {
  readFileSync: (path: URL, encoding: "utf8") => string;
};
const appCssSource = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");
const readmeSource = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const packageLock = JSON.parse(
  readFileSync(new URL("../../package-lock.json", import.meta.url), "utf8")
) as { packages: { "": { engines?: { node?: string } } } };

describe("project setup", () => {
  test("runs vitest", () => {
    expect(true).toBe(true);
  });

  test("typechecks both TypeScript projects explicitly", () => {
    expect(packageJson.scripts.typecheck).toBe(
      "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit"
    );
  });

  test("pins and documents the locked toolchain Node requirement", () => {
    const manifest = packageJson as typeof packageJson & {
      engines?: { node?: string };
    };
    const requiredNode = "^20.19.0 || >=22.12.0";

    expect(manifest.engines?.node).toBe(requiredNode);
    expect(packageLock.packages[""].engines?.node).toBe(requiredNode);
    expect(readmeSource).toContain(`Node.js \`${requiredNode}\``);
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
    expect(backgroundSource).toContain(
      "背景较复杂，已自动使用保守识别；必要时请保留原背景"
    );
    expect(backgroundSource).not.toContain(
      "背景较复杂，已自动使用保守识别；必要时请保留原背景。"
    );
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
    expectUniqueOrder(appSource, ["<ImageUploader", "<SettingsPanel"]);
    expectUniqueOrder(settingsPanelSource, [
      'id="mode-title"',
      "<BackgroundSettings",
      'id="size-title"',
      'id="detail-title"',
      '<details className="advanced-settings">'
    ]);

    const advancedStart = settingsPanelSource.indexOf('<details className="advanced-settings">');
    const advancedBody = settingsPanelSource.indexOf('<div className="advanced-settings-body">');
    const advancedEnd = settingsPanelSource.indexOf("</details>", advancedBody);
    const advancedSections = ['id="crop-title"', 'id="cleanup-title"', 'id="display-title"'];

    expect(countOccurrences(settingsPanelSource, '<details className="advanced-settings">')).toBe(1);
    expect(advancedStart).toBeLessThan(advancedBody);
    expect(advancedBody).toBeLessThan(advancedEnd);
    for (const marker of advancedSections) {
      expect(countOccurrences(settingsPanelSource, marker)).toBe(1);
      const markerIndex = settingsPanelSource.indexOf(marker);
      expect(markerIndex).toBeGreaterThan(advancedBody);
      expect(markerIndex).toBeLessThan(advancedEnd);
    }

    expect(settingsPanelSource).not.toContain("参数修改会自动更新图纸");
  });

  test("keeps oversized canvases reachable and preview content page-scrollable", () => {
    expect(appCssSource).toContain(".canvas-scroll");
    const canvasScrollRule = getCssRule(appCssSource, ".canvas-scroll");
    const patternCanvasRule = getCssRule(appCssSource, ".pattern-canvas");
    const canvasWorkspaceRules = getCssRules(appCssSource, ".canvas-workspace").join("\n");

    expect(canvasScrollRule).not.toContain("align-items: center");
    expect(canvasScrollRule).not.toContain("justify-content: center");
    expect(patternCanvasRule).toContain("margin: auto");
    expect(canvasWorkspaceRules).not.toMatch(/(?:\{|;)\s*height\s*:/);
    expect(canvasWorkspaceRules).not.toMatch(/overflow\s*:\s*hidden/);
  });

  test("collects repeated and grouped selector rules across media blocks", () => {
    const fixture = [
      ".canvas-workspace { min-width: 0; }",
      "@media (max-width: 800px) {",
      "  .other,",
      "  .canvas-workspace { height: 100vh; }",
      "}"
    ].join("\n");

    const rules = getCssRules(fixture, ".canvas-workspace");

    expect(rules).toHaveLength(2);
    expect(rules.join("\n")).toContain("height: 100vh");
  });
});

function expectUniqueOrder(source: string, markers: string[]) {
  const positions = markers.map((marker) => {
    expect(countOccurrences(source, marker), `marker ${marker}`).toBe(1);
    return source.indexOf(marker);
  });

  expect(positions.every((position) => position >= 0)).toBe(true);
  for (let index = 1; index < positions.length; index += 1) {
    expect(positions[index], `marker ${markers[index]}`).toBeGreaterThan(positions[index - 1]);
  }
}

function countOccurrences(source: string, marker: string): number {
  return source.split(marker).length - 1;
}

function getCssRule(source: string, selector: string): string {
  return getCssRules(source, selector)[0];
}

function getCssRules(source: string, selector: string): string[] {
  const rules: string[] = [];
  let segmentStart = 0;

  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "}") {
      segmentStart = index + 1;
      continue;
    }

    if (source[index] !== "{") {
      continue;
    }

    const selectorText = source.slice(segmentStart, index).trim();
    segmentStart = index + 1;
    if (selectorText.startsWith("@")) {
      continue;
    }

    const selectors = selectorText.split(",").map((candidate) => candidate.trim());
    if (!selectors.includes(selector)) {
      continue;
    }

    const end = findMatchingBrace(source, index);
    rules.push(`${selectorText} {${source.slice(index + 1, end)}}`);
  }

  expect(rules.length, `CSS rules ${selector}`).toBeGreaterThan(0);
  return rules;
}

function findMatchingBrace(source: string, openingBrace: number): number {
  let depth = 0;
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === "{") {
      depth += 1;
    } else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  throw new Error(`CSS rule at ${openingBrace} has no closing brace`);
}
