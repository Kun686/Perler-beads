/// <reference types="vite/client" />
import appCss from "../app/App.css?raw";
import { describe, expect, test } from "vitest";

describe("Task 2 mobile interaction targets", () => {
  test("keeps compact rail controls at least 44px tall on mobile", () => {
    const mobileStyles = appCss.slice(appCss.indexOf("@media (max-width: 560px)"));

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
    const mobileStyles = appCss.slice(appCss.indexOf("@media (max-width: 560px)"));

    expect(mobileStyles).toMatch(/\.tabs button\s*\{[^}]*min-height:\s*44px;/);
    expect(mobileStyles).toMatch(
      /\.tool-buttons button,\s*\.replace-button\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;[^}]*max-width:\s*44px;[^}]*max-height:\s*44px;/
    );
  });
});
