import type { BackgroundTolerance, GeneratorSettings } from "../../types/settings";
import type { ValidationResult } from "./validateImageFile";

export const MIN_PATTERN_SIZE = 10;
export const MAX_PATTERN_WIDTH = 300;
export const MAX_PATTERN_HEIGHT = 300;
export const MAX_PATTERN_CELLS = 90000;
export const MAX_CLEANUP_THRESHOLD = 999;

const BACKGROUND_TOLERANCES = new Set<BackgroundTolerance>([
  "conservative",
  "balanced",
  "broad"
]);

export function validateSettings(settings: GeneratorSettings): ValidationResult {
  if (!isPositiveInteger(settings.width) || !isPositiveInteger(settings.height)) {
    return {
      ok: false,
      message: "宽度和高度必须是大于 0 的整数。"
    };
  }

  if (settings.width < MIN_PATTERN_SIZE || settings.height < MIN_PATTERN_SIZE) {
    return {
      ok: false,
      message: `宽度和高度不能小于 ${MIN_PATTERN_SIZE}。`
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

  if (!BACKGROUND_TOLERANCES.has(settings.backgroundTolerance)) {
    return {
      ok: false,
      message: "\u80cc\u666f\u8bc6\u522b\u8303\u56f4\u65e0\u6548\u3002"
    };
  }

  if (!isIntegerBetween(settings.colorMergeThreshold, 0, 100)) {
    return {
      ok: false,
      message: "颜色合并阈值必须是 0 到 100 的整数。"
    };
  }

  if (!isIntegerBetween(settings.smallColorMergeCount, 0, MAX_CLEANUP_THRESHOLD)) {
    return {
      ok: false,
      message: "合并少量色号必须是非负整数。"
    };
  }

  if (!isIntegerBetween(settings.isolatedCleanupCount, 0, MAX_CLEANUP_THRESHOLD)) {
    return {
      ok: false,
      message: "清理孤立区域必须是非负整数。"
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

function isIntegerBetween(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}
