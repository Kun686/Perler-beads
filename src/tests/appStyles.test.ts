/// <reference types="vite/client" />
import appCss from "../app/App.css?raw";
import { describe, expect, test } from "vitest";

describe("Task 2 mobile interaction targets", () => {
  test("keeps compact rail controls at least 44px tall on mobile", () => {
    const mobileStyles = getMediaRule(appCss, "max-width: 560px");

    expect(mobileStyles).toMatch(
      /\.source-change-button\s*\{[^}]*min-height:\s*44px;/
    );
    expect(mobileStyles).toMatch(
      /\.primary-button\s*\{[^}]*min-height:\s*44px;/
    );
    expect(mobileStyles).toMatch(
      /\.choice-grid button\s*\{[^}]*min-height:\s*44px;/
    );
  });
});

describe("Task 3 preview workspace contracts", () => {
  test("assigns the preview's logical regions to stable grid areas", () => {
    expect(appCss).toMatch(
      /\.pattern-preview\s*\{[^}]*grid-template-areas:\s*"topline"\s*"tools"\s*"stage"\s*"status";/
    );
    expect(appCss).toMatch(/\.preview-topline\s*\{[^}]*grid-area:\s*topline;/);
    expect(appCss).toMatch(/\.preview-tools\s*\{[^}]*grid-area:\s*tools;/);
    expect(appCss).toMatch(/\.preview-stage-region\s*\{[^}]*grid-area:\s*stage;/);
    expect(appCss).toMatch(/\.canvas-status\s*\{[^}]*grid-area:\s*status;/);
  });

  test("keeps preview tabs and tool buttons at least 44px on mobile", () => {
    const mobileStyles = getMediaRule(appCss, "max-width: 560px");

    expect(mobileStyles).toMatch(/\.tabs button\s*\{[^}]*min-height:\s*44px;/);
    expect(mobileStyles).toMatch(
      /\.tool-buttons button,\s*\.replace-button\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;[^}]*max-width:\s*44px;[^}]*max-height:\s*44px;/
    );
  });
});

describe("Task 4 material and export contracts", () => {
  test("keeps export hover hierarchy explicit instead of applying generic charcoal", () => {
    expect(appCss).not.toMatch(/\.export-actions button:hover:not\(:disabled\)\s*\{/);
    expect(appCss).toMatch(
      /\.export-actions button\.export-primary:hover:not\(:disabled\)\s*\{[^}]*background:\s*#d94b30;[^}]*color:\s*#fff;/
    );
    expect(appCss).toMatch(
      /\.export-actions button\.export-secondary:hover:not\(:disabled\)\s*\{[^}]*background:\s*#f4f7f8;[^}]*color:\s*#40515a;/
    );
  });

  test("uses the binding selection accent for selected and brush states", () => {
    expect(appCss).toMatch(
      /\.color-list-item\.selected-color-row\s*\{[^}]*box-shadow:\s*inset 3px 0 #0E7C76;/
    );
    expect(appCss).toMatch(
      /\.color-list-item\.brush-color-row \.color-identity strong\s*\{[^}]*color:\s*#0E7C76;/
    );
  });
});

describe("Task 5 compact overflow regression", () => {
  test("allows preview grid and flex children to shrink within the mobile viewport", () => {
    const mobileStyles = getMediaRule(appCss, "max-width: 560px");

    expect(mobileStyles).toMatch(
      /\.pattern-preview,\s*\.pattern-preview > \*,\s*\.preview-topline > \*,\s*\.preview-tools > \*\s*\{[^}]*min-width:\s*0;/
    );
  });

  test("keeps 801px and 561px preview rows shrinkable before compact mode", () => {
    const tabletStyles = getMediaRule(appCss, "max-width: 1260px");
    const singleColumnStyles = getMediaRule(appCss, "max-width: 800px");

    expect(tabletStyles).toMatch(
      /\.pattern-preview,\s*\.pattern-preview > \*,\s*\.preview-topline > \*,\s*\.preview-tools > \*\s*\{[^}]*min-width:\s*0;/
    );
    expect(tabletStyles).toMatch(
      /\.workbench-layout\s*\{[^}]*grid-template-columns:\s*270px minmax\(0, 1fr\);/
    );
    expect(singleColumnStyles).toMatch(
      /\.workbench-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/
    );
  });

  test("keeps toolbar actions reachable at 801px and 561px without overlap", () => {
    const tabletStyles = getMediaRule(appCss, "max-width: 1260px");
    const compactStyles = getMediaRule(appCss, "max-width: 560px");

    expect(tabletStyles).toMatch(
      /\.preview-tools\s*\{[^}]*flex-wrap:\s*wrap;/
    );
    expect(tabletStyles).toMatch(
      /\.tool-buttons\s*\{[^}]*flex:\s*1 1 320px;[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;/
    );
    expect(tabletStyles).toMatch(
      /\.preview-tools-end\s*\{[^}]*flex:\s*1 1 280px;[^}]*max-width:\s*100%;/
    );
    expect(compactStyles).toMatch(
      /\.preview-tools\s*\{[^}]*flex-direction:\s*column;[^}]*flex-wrap:\s*nowrap;/
    );
    expect(compactStyles).toMatch(
      /\.tool-buttons,\s*\.preview-tools-end\s*\{[^}]*flex:\s*0 0 auto;/
    );
  });
});

describe("CSS media-rule helper", () => {
  test("stops at the matching media brace", () => {
    const fixture = [
      "@media (max-width: 560px) {",
      "  .inside { min-width: 0; }",
      "}",
      ".outside { min-width: 0; }"
    ].join("\n");

    const compact = getMediaRule(fixture, "max-width: 560px");

    expect(compact).toContain(".inside");
    expect(compact).not.toContain(".outside");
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
