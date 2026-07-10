import { getMaxColorsForDetail } from "../lib/settings/generatorPresets";
import {
  MAX_PATTERN_HEIGHT,
  MAX_PATTERN_WIDTH,
  MIN_PATTERN_SIZE,
  validateSettings
} from "../lib/validation/validateSettings";
import type {
  BackgroundMode,
  ColorDetail,
  GeneratorSettings,
  ImageMode
} from "../types/settings";

type SettingsPanelProps = {
  settings: GeneratorSettings;
  isGenerating: boolean;
  sourceAspectRatio: number | null;
  onChange: (settings: GeneratorSettings) => void;
};

const presets = [29, 58, 87, 116];

const imageModes: Array<{ value: ImageMode; label: string; note: string }> = [
  { value: "cartoon", label: "卡通", note: "线稿与纯色优先" },
  { value: "photo", label: "照片", note: "保留明暗过渡" }
];

const colorDetails: Array<{ value: ColorDetail; label: string; note: string }> = [
  { value: "simple", label: "简洁", note: "最多 8 色" },
  { value: "standard", label: "标准", note: "最多 16 色" },
  { value: "rich", label: "丰富", note: "最多 32 色" }
];

const backgroundModes: Array<{ value: BackgroundMode; label: string }> = [
  { value: "white-beads", label: "白色豆" },
  { value: "empty", label: "留空" },
  { value: "color", label: "自定义色" }
];

export function SettingsPanel({
  settings,
  isGenerating,
  sourceAspectRatio,
  onChange
}: SettingsPanelProps) {
  const validation = validateSettings(settings);
  const canvasCells = Math.max(0, Math.floor(settings.width * settings.height));
  const boardColumns = settings.width > 0 ? Math.ceil(settings.width / settings.boardWidth) : 0;
  const boardRows = settings.height > 0 ? Math.ceil(settings.height / settings.boardHeight) : 0;

  function update(partial: Partial<GeneratorSettings>) {
    onChange({ ...settings, ...partial });
  }

  function updateWidthWithAspectRatio(width: number) {
    const nextWidth = clampInteger(width, MIN_PATTERN_SIZE, MAX_PATTERN_WIDTH);
    const nextHeight = sourceAspectRatio
      ? clampInteger(Math.round(nextWidth / sourceAspectRatio), MIN_PATTERN_SIZE, MAX_PATTERN_HEIGHT)
      : settings.height;

    update({ width: nextWidth, height: nextHeight });
  }

  function updateImageMode(imageMode: ImageMode) {
    update({
      imageMode,
      samplingMode: imageMode === "photo" ? "smooth" : "auto",
      maxColors: getMaxColorsForDetail(settings.colorDetail, imageMode)
    });
  }

  function updateColorDetail(colorDetail: ColorDetail) {
    update({
      colorDetail,
      maxColors: getMaxColorsForDetail(colorDetail, settings.imageMode)
    });
  }

  function updateBackgroundMode(backgroundMode: BackgroundMode) {
    update({
      backgroundMode,
      removeBackground: backgroundMode === "empty",
      backgroundColor: backgroundMode === "white-beads" ? "#ffffff" : settings.backgroundColor
    });
  }

  return (
    <div className="settings-stack">
      <section className="control-group" aria-labelledby="size-title">
        <div className="control-heading-row">
          <h3 id="size-title">成品尺寸</h3>
          <strong>{settings.width}×{settings.height}</strong>
        </div>

        <label className="range-field compact-range">
          <span>横向豆子</span>
          <input
            type="range"
            min={MIN_PATTERN_SIZE}
            max={MAX_PATTERN_WIDTH}
            step="1"
            value={settings.width}
            onChange={(event) => updateWidthWithAspectRatio(Number(event.target.value))}
          />
          <output>{settings.width}</output>
        </label>

        <div className="preset-grid" aria-label="常用尺寸">
          {presets.map((size) => (
            <button
              key={size}
              type="button"
              className={settings.width === size && settings.height === size ? "selected" : ""}
              onClick={() => update({ width: size, height: size })}
            >
              <span>{size} × {size}</span>
              <small>{(size * size).toLocaleString()} 格</small>
            </button>
          ))}
        </div>

        <div className="field-grid">
          <label>
            宽度
            <input
              type="number"
              inputMode="numeric"
              min={MIN_PATTERN_SIZE}
              max={MAX_PATTERN_WIDTH}
              step="1"
              value={settings.width}
              onChange={(event) => update({ width: Number(event.target.value) })}
            />
          </label>
          <label>
            高度
            <input
              type="number"
              inputMode="numeric"
              min={MIN_PATTERN_SIZE}
              max={MAX_PATTERN_HEIGHT}
              step="1"
              value={settings.height}
              onChange={(event) => update({ height: Number(event.target.value) })}
            />
          </label>
        </div>

        <dl className="quick-stats">
          <div>
            <dt>画布</dt>
            <dd>{canvasCells.toLocaleString()} 格</dd>
          </div>
          <div>
            <dt>难度</dt>
            <dd>{getDifficulty(settings.width, settings.height)}</dd>
          </div>
          <div>
            <dt>分板</dt>
            <dd>{boardColumns} × {boardRows}</dd>
          </div>
        </dl>
      </section>

      <section className="control-group" aria-labelledby="mode-title">
        <h3 id="mode-title">图像模式</h3>
        <div className="choice-grid two-up">
          {imageModes.map((mode) => (
            <button
              key={mode.value}
              type="button"
              className={settings.imageMode === mode.value ? "selected" : ""}
              aria-pressed={settings.imageMode === mode.value}
              onClick={() => updateImageMode(mode.value)}
            >
              <strong>{mode.label}</strong>
              <small>{mode.note}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="control-group" aria-labelledby="detail-title">
        <h3 id="detail-title">颜色精度</h3>
        <div className="choice-grid three-up">
          {colorDetails.map((detail) => (
            <button
              key={detail.value}
              type="button"
              className={settings.colorDetail === detail.value ? "selected" : ""}
              aria-pressed={settings.colorDetail === detail.value}
              onClick={() => updateColorDetail(detail.value)}
            >
              <strong>{detail.label}</strong>
              <small>
                {detail.value === "rich" && settings.imageMode === "photo"
                  ? "最多 64 色"
                  : detail.note}
              </small>
            </button>
          ))}
        </div>
      </section>

      <section className="control-group" aria-labelledby="background-title">
        <h3 id="background-title">背景处理</h3>
        <div className="segmented-control background-control">
          {backgroundModes.map((mode) => (
            <button
              key={mode.value}
              type="button"
              className={settings.backgroundMode === mode.value ? "selected" : ""}
              aria-pressed={settings.backgroundMode === mode.value}
              onClick={() => updateBackgroundMode(mode.value)}
            >
              {mode.label}
            </button>
          ))}
        </div>
        {settings.backgroundMode === "color" ? (
          <label className="color-field">
            背景豆颜色
            <input
              type="color"
              value={settings.backgroundColor}
              onChange={(event) => update({ backgroundColor: event.target.value })}
            />
          </label>
        ) : null}
      </section>

      <details className="advanced-settings">
        <summary>高级设置</summary>
        <div className="advanced-settings-body">
          <section className="control-group" aria-labelledby="crop-title">
            <h3 id="crop-title">裁剪方式</h3>
            <div className="option-list">
              {[
                ["cover", "居中裁剪"],
                ["contain", "完整显示"],
                ["stretch", "拉伸填满"]
              ].map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    checked={settings.cropMode === value}
                    onChange={() => update({ cropMode: value as GeneratorSettings["cropMode"] })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </section>

          <section className="control-group" aria-labelledby="cleanup-title">
            <h3 id="cleanup-title">图纸整理</h3>
            <label className="range-field">
              <span>合并少量色号</span>
              <input
                type="range"
                min="0"
                max="20"
                step="1"
                value={settings.smallColorMergeCount}
                onChange={(event) => update({ smallColorMergeCount: Number(event.target.value) })}
              />
              <output>{settings.smallColorMergeCount}</output>
            </label>
            <p className="control-help">0 为自动；仅合并数量很少、视觉接近或分散成孤点的色号。</p>

            <label className="range-field">
              <span>清理包围杂点</span>
              <input
                type="range"
                min="0"
                max="12"
                step="1"
                value={settings.isolatedCleanupCount}
                onChange={(event) => update({ isolatedCleanupCount: Number(event.target.value) })}
              />
              <output>{settings.isolatedCleanupCount}</output>
            </label>
            <p className="control-help">0 为自动；只处理被同一邻色明显包围的小区域。</p>
          </section>

          <section className="control-group" aria-labelledby="display-title">
            <h3 id="display-title">图纸显示</h3>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={settings.showGrid}
                onChange={(event) => update({ showGrid: event.target.checked })}
              />
              显示格子线
            </label>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={settings.showColorCode}
                onChange={(event) => update({ showColorCode: event.target.checked })}
              />
              显示颜色编号
            </label>
          </section>
        </div>
      </details>

      {!validation.ok ? <p className="inline-warning">{validation.message}</p> : null}
      <div className={`processing-status ${isGenerating ? "active" : ""}`} role="status">
        <span className="processing-dot" aria-hidden="true" />
        {isGenerating ? "正在自动优化图纸..." : "参数修改会自动更新图纸"}
      </div>
    </div>
  );
}

function getDifficulty(width: number, height: number): string {
  const largest = Math.max(width, height);
  if (largest <= 29) return "新手";
  if (largest <= 58) return "普通";
  if (largest <= 87) return "进阶";
  return "复杂";
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}
