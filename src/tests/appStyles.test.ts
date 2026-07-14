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
