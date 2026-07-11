import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { SettingsPanel } from "../components/SettingsPanel";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";
import type { GeneratorSettings } from "../types/settings";

describe("SettingsPanel advanced controls", () => {
  test("renders crop choices as one named native radio group", () => {
    const markup = renderSettings();
    const cropGroup = markup.match(
      /<div[^>]*role="radiogroup"[^>]*aria-labelledby="crop-title"[^>]*>[\s\S]*?<\/div>/
    )?.[0] ?? "";
    const radios = cropGroup.match(/<input[^>]*type="radio"[^>]*\/>/g) ?? [];

    expect(cropGroup).not.toBe("");
    expect(radios).toHaveLength(3);
    expect(radios.every((radio) => radio.includes('name="crop-mode"'))).toBe(true);
    expect(radios.filter((radio) => radio.includes("checked"))).toHaveLength(1);
    expect(radios.every((radio) => !radio.includes("tabindex"))).toBe(true);
  });

  test("describes zero cleanup thresholds truthfully for each image mode", () => {
    const cartoon = renderSettings({ imageMode: "cartoon" });
    const photo = renderSettings({ imageMode: "photo" });

    expect(cartoon.match(/0 为自动/g)).toHaveLength(2);
    expect(cartoon).not.toContain("0 为关闭");
    expect(photo.match(/0 为关闭/g) ?? []).toHaveLength(2);
    expect(photo).not.toContain("0 为自动");
  });
});

function renderSettings(partial: Partial<GeneratorSettings> = {}): string {
  return renderToStaticMarkup(
    <SettingsPanel
      settings={{ ...DEFAULT_GENERATOR_SETTINGS, ...partial }}
      isGenerating={false}
      sourceAspectRatio={null}
      backgroundAnalysis={null}
      mappedBackgroundColor={null}
      onChange={() => undefined}
    />
  );
}
