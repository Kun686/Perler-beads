import { describe, expect, test } from "vitest";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";
import { validateSettings } from "../lib/validation/validateSettings";

describe("validateSettings", () => {
  test("rejects an invalid background tolerance with the required message", () => {
    const settings = { ...DEFAULT_GENERATOR_SETTINGS };
    Object.assign(settings, { backgroundTolerance: "invalid" });

    expect(validateSettings(settings)).toEqual({
      ok: false,
      message: "\u80cc\u666f\u8bc6\u522b\u8303\u56f4\u65e0\u6548\u3002"
    });
  });

  test("ignores retired application settings fields", () => {
    const settings = { ...DEFAULT_GENERATOR_SETTINGS };
    Object.assign(settings, {
      dithering: "strong",
      colorMergeThreshold: -1,
      samplingMode: "dominant"
    });

    expect(validateSettings(settings)).toEqual({ ok: true });
  });
});
