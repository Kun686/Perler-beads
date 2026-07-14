/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";

const nodeFsSpecifier = "node:fs";
const { readFileSync } = await import(/* @vite-ignore */ nodeFsSpecifier) as {
  readFileSync: (path: URL, encoding: "utf8") => string;
};
const appCssSource = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");
const jsxSources = import.meta.glob(
  ["../app/**/*.tsx", "../components/**/*.tsx"],
  { eager: true, import: "default", query: "?raw" }
) as Record<string, string>;

describe("workbench shell layout", () => {
  test("keeps desktop rails sticky and internally scrollable", () => {
    const railRule = getCssRule(appCssSource, ".workbench-rail");

    expect(railRule).toContain("position: sticky");
    expect(railRule).toContain("top: 10px");
    expect(railRule).toContain("height: calc(100vh - 92px)");
    expect(railRule).toContain("max-height: calc(100vh - 20px)");
    expect(railRule).toContain("overflow-y: auto");
  });

  test("reflows active workbench selectors at tablet and mobile widths", () => {
    const tablet = getMediaRule(appCssSource, "max-width: 1260px");
    const mobile = getMediaRule(appCssSource, "max-width: 800px");

    expect(getCssRule(tablet, ".workbench-layout")).toContain(
      "grid-template-columns: 270px minmax(0, 1fr)"
    );
    expect(getCssRule(tablet, ".workbench-layout")).toContain("overflow: visible");
    expect(getCssRule(tablet, ".materials-rail")).toContain("position: static");
    expect(getCssRule(tablet, ".materials-rail")).toContain("grid-column: 1 / -1");

    expect(getCssRule(mobile, ".workbench-layout")).toContain(
      "grid-template-columns: minmax(0, 1fr)"
    );
    expect(getCssRule(mobile, ".workbench-rail")).toContain("position: static");
    expect(getCssRule(mobile, ".workbench-rail")).toContain("height: auto");
    expect(getCssRule(mobile, ".workbench-rail")).toContain("max-height: none");
    expect(getCssRule(mobile, ".workbench-rail")).toContain("overflow: visible");
    expect(getCssRules(mobile, ".canvas-workspace")).toContain("grid-row: 2");
    expect(getCssRules(mobile, ".materials-rail")).toContain("grid-column: 1");
    expect(getCssRules(mobile, ".materials-rail")).toContain("grid-row: 3");
  });

  test("implements the final responsive transitions without obsolete selectors", () => {
    const tablet = getMediaRule(appCssSource, "max-width: 1260px");
    const mobile = getMediaRule(appCssSource, "max-width: 800px");
    const compact = getMediaRule(appCssSource, "max-width: 560px");

    expect(getCssRule(tablet, ".workbench-header")).toContain(
      "grid-template-columns: 270px minmax(0, 1fr)"
    );
    expect(getCssRule(tablet, ".workbench-privacy")).toContain("display: none");
    expect(getCssRule(tablet, ".materials-rail")).toContain("border-left: 0");
    expect(getCssRule(tablet, ".materials-rail")).toContain(
      "border-top: 1px solid #d8e0e2"
    );

    expect(getCssRule(mobile, ".app-shell")).toContain("margin-top: 8px");
    expect(getCssRule(mobile, ".workbench-file")).toContain("display: none");
    expect(getCssRule(mobile, ".workbench-privacy")).toContain("display: inline-flex");
    expect(getCssRules(mobile, ".settings-rail")).toContain("grid-row: 1");
    expect(getCssRules(mobile, ".settings-rail")).toContain("border-right: 0");
    expect(getCssRules(mobile, ".canvas-workspace")).toContain("min-height: 620px");

    expect(getCssRule(compact, ".app-shell")).toContain("width: calc(100% - 16px)");
    expect(getCssRule(compact, ".preview-topline")).toContain("padding: 0");
    expect(getCssRule(compact, ".pattern-meta")).toContain("padding: 7px 12px");
    expect(compact).toMatch(
      /\.canvas-stage,\s*\.empty-state\s*\{[^}]*min-height:\s*360px;/
    );

    for (const obsoleteClass of [
      "panel",
      "app-header",
      "brand-lockup",
      "preview-panel",
      "stats-panel",
      "tool-panel",
      "source-preview",
      "panel-heading-row",
      "status-pill"
    ]) {
      expect(
        hasCssClassSelector(appCssSource, obsoleteClass),
        `CSS class .${obsoleteClass}`
      ).toBe(false);
      for (const [path, source] of Object.entries(jsxSources)) {
        expect(
          hasJsxClassReference(source, obsoleteClass),
          `JSX class ${obsoleteClass} in ${path}`
        ).toBe(false);
      }
    }

    expect(hasCssClassSelector(appCssSource, "control-heading-row")).toBe(true);
    expect(
      Object.values(jsxSources).some((source) => hasJsxClassReference(source, "control-heading-row"))
    ).toBe(true);
  });

  test("detects grouped CSS and JSX class references without prefix false positives", () => {
    expect(hasCssClassSelector(".preview-panel, .safe { display: block; }", "preview-panel"))
      .toBe(true);
    expect(hasCssClassSelector(".preview-panel-shell { display: block; }", "preview-panel"))
      .toBe(false);
    expect(hasJsxClassReference('<div className="safe preview-panel" />', "preview-panel"))
      .toBe(true);
    expect(hasJsxClassReference('<div className="preview-panel-shell" />', "preview-panel"))
      .toBe(false);
  });

  test("collects a selector from first, middle, and last grouped positions", () => {
    const fixture = [
      ".target, .first { --position: first; }",
      ".second, .target, .third { --position: middle; }",
      ".fourth, .target { --position: last; }"
    ].join("\n");

    const rules = getCssRules(fixture, ".target");

    expect(rules).toContain("--position: first");
    expect(rules).toContain("--position: middle");
    expect(rules).toContain("--position: last");
    expect(rules.match(/--position:/g)).toHaveLength(3);
    expect(getCssRule(fixture, ".target")).toContain("--position: first");
  });
});

function getMediaRule(source: string, condition: string): string {
  const start = source.indexOf(`@media (${condition}) {`);
  expect(start, `media query ${condition}`).toBeGreaterThanOrEqual(0);

  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === "{") {
      depth += 1;
    } else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, index + 1);
      }
    }
  }

  throw new Error(`media query ${condition} has no closing brace`);
}

function getCssRule(source: string, selector: string): string {
  return findCssRules(source, selector)[0];
}

function getCssRules(source: string, selector: string): string {
  return findCssRules(source, selector).join("\n");
}

function findCssRules(source: string, selector: string): string[] {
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

function hasCssClassSelector(source: string, className: string): boolean {
  const classPattern = new RegExp(
    `(^|[^A-Za-z0-9_-])\\.${escapeRegExp(className)}(?![A-Za-z0-9_-])`
  );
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
    if (!selectorText.startsWith("@") && classPattern.test(selectorText)) {
      return true;
    }
  }

  return false;
}

function hasJsxClassReference(source: string, className: string): boolean {
  const classPattern = new RegExp(
    `(^|[^A-Za-z0-9_-])${escapeRegExp(className)}(?![A-Za-z0-9_-])`
  );
  const patterns = [
    /className\s*=\s*"([^"]*)"/g,
    /className\s*=\s*'([^']*)'/g,
    /className\s*=\s*\{\s*`([\s\S]*?)`\s*\}/g,
    /className\s*=\s*\{([^{}]*)\}/g
  ];

  return patterns.some((pattern) =>
    Array.from(source.matchAll(pattern), (match) => match[1]).some((value) =>
      classPattern.test(value)
    )
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
