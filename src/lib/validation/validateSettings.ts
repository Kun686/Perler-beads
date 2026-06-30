import type { GeneratorSettings } from "../../types/settings";
import type { ValidationResult } from "./validateImageFile";

export const MAX_PATTERN_WIDTH = 150;
export const MAX_PATTERN_HEIGHT = 150;
export const MAX_PATTERN_CELLS = 22500;

export function validateSettings(settings: GeneratorSettings): ValidationResult {
  if (!isPositiveInteger(settings.width) || !isPositiveInteger(settings.height)) {
    return {
      ok: false,
      message: "宽度和高度必须是大于 0 的整数。"
    };
  }

  if (settings.width > MAX_PATTERN_WIDTH || settings.height > MAX_PATTERN_HEIGHT) {
    return {
      ok: false,
      message: "当前尺寸过大，可能导致浏览器卡顿。请降低宽高或分批生成。"
    };
  }

  if (settings.width * settings.height > MAX_PATTERN_CELLS) {
    return {
      ok: false,
      message: "当前尺寸过大，可能导致浏览器卡顿。请降低宽高或分批生成。"
    };
  }

  if (!isPositiveInteger(settings.boardWidth) || !isPositiveInteger(settings.boardHeight)) {
    return {
      ok: false,
      message: "拼豆板尺寸必须是大于 0 的整数。"
    };
  }

  return { ok: true };
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}
