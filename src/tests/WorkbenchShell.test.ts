import { describe, expect, test } from "vitest";

const nodeFsSpecifier = "node:fs";
const { readFileSync } = await import(/* @vite-ignore */ nodeFsSpecifier) as {
  readFileSync: (path: URL, encoding: "utf8") => string;
};
const appCssSource = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");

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
    expect(getCssRule(mobile, ".canvas-workspace")).toContain("grid-row: 2");
    expect(getCssRule(mobile, ".materials-rail")).toContain("grid-column: auto");
    expect(getCssRule(mobile, ".materials-rail")).toContain("grid-row: 3");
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
  const start = source.indexOf(`${selector} {`);
  expect(start, `CSS rule ${selector}`).toBeGreaterThanOrEqual(0);
  const end = source.indexOf("}", start);
  expect(end, `CSS rule ${selector} closing brace`).toBeGreaterThan(start);
  return source.slice(start, end + 1);
}
