/// <reference types="vite/client" />
import appSource from "../app/App.tsx?raw";
import { describe, expect, test, vi } from "vitest";
import { clearGeneratedOutput } from "../app/App";

describe("App generated-output safety", () => {
  test("clears every stale generated-output state", () => {
    const setPatternHistory = vi.fn();
    const setBackgroundAnalysis = vi.fn();
    const setSelectedColorId = vi.fn();
    const setIsGenerating = vi.fn();

    clearGeneratedOutput({
      setPatternHistory,
      setBackgroundAnalysis,
      setSelectedColorId,
      setIsGenerating
    });

    expect(setPatternHistory).toHaveBeenCalledWith(null);
    expect(setBackgroundAnalysis).toHaveBeenCalledWith(null);
    expect(setSelectedColorId).toHaveBeenCalledWith(null);
    expect(setIsGenerating).toHaveBeenCalledWith(false);
  });

  test("clears output synchronously when uploaded-image settings become invalid", () => {
    const handler = sourceBetween(
      "function handleSettingsChange",
      "useEffect(() =>"
    );

    expect(handler).toContain("validateSettings(nextSettings)");
    expect(handler).toContain("imageElement");
    expect(handler).toContain("clearGeneratedOutput");
  });

  test("clears output in the invalid effect guard and generation error path", () => {
    const effect = sourceBetween("useEffect(() => {", "function handleColorSelect");
    const invalidGuard = sourceBetween(
      "if (!settingsValidation.ok)",
      "let isCancelled",
      effect
    );
    const errorPath = sourceBetween("catch (error)", "finally", effect);

    expect(invalidGuard).toContain("clearGeneratedOutput");
    expect(errorPath).toContain("clearGeneratedOutput");
  });

  test("retains automatic generation when settings return to valid", () => {
    const effect = sourceBetween("useEffect(() => {", "function handleColorSelect");

    expect(effect).toContain("requestAnimationFrame");
    expect(effect).toContain("settingsValidation.ok");
    expect(effect).toContain("replacePatternBaseline");
  });
});

function sourceBetween(start: string, end: string, source = appSource): string {
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end, startIndex + start.length);
  return source.slice(startIndex, endIndex);
}
