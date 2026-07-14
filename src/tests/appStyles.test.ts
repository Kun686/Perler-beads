import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const appCss = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");

describe("Task 2 mobile interaction targets", () => {
  test("keeps compact rail controls at least 44px tall on mobile", () => {
    const mobileStyles = appCss.slice(appCss.indexOf("@media (max-width: 560px)"));

    expect(mobileStyles).toMatch(
      /\.source-change-button\s*\{[\s\S]*?min-height:\s*44px;/
    );
    expect(mobileStyles).toMatch(
      /\.primary-button\s*\{[\s\S]*?min-height:\s*44px;/
    );
    expect(mobileStyles).toMatch(
      /\.choice-grid button\s*\{[\s\S]*?min-height:\s*44px;/
    );
  });
});
