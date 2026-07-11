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
});
