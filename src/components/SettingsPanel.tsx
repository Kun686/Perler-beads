import type { GeneratorSettings, MaxColors } from "../types/settings";
import { validateSettings } from "../lib/validation/validateSettings";

type SettingsPanelProps = {
  settings: GeneratorSettings;
  canGenerate: boolean;
  isGenerating: boolean;
  isDirty: boolean;
  onChange: (settings: GeneratorSettings) => void;
  onGenerate: () => void;
};

const presets = [29, 58, 87, 116];
const maxColorOptions: Array<{ value: MaxColors; label: string; note: string }> = [
  { value: 16, label: "16 色", note: "更简单" },
  { value: 32, label: "32 色", note: "推荐" },
  { value: 64, label: "64 色", note: "更接近原图" }
];

export function SettingsPanel({
  settings,
  canGenerate,
  isGenerating,
  isDirty,
  onChange,
  onGenerate
}: SettingsPanelProps) {
  const validation = validateSettings(settings);
  const totalBeads =
    Number.isFinite(settings.width) && Number.isFinite(settings.height)
      ? Math.max(0, Math.floor(settings.width * settings.height))
      : 0;
  const boardColumns =
    settings.width > 0 ? Math.ceil(settings.width / settings.boardWidth) : 0;
  const boardRows =
    settings.height > 0 ? Math.ceil(settings.height / settings.boardHeight) : 0;

  function update(partial: Partial<GeneratorSettings>) {
    onChange({ ...settings, ...partial });
  }

  return (
    <div className="settings-stack">
      <section className="control-group" aria-labelledby="size-title">
        <h3 id="size-title">拼豆尺寸</h3>
        <div className="preset-grid">
          {presets.map((size) => (
            <button
              key={size}
              type="button"
              className={settings.width === size && settings.height === size ? "selected" : ""}
              onClick={() => update({ width: size, height: size })}
            >
              <span>{size} x {size}</span>
              <small>{size * size} 颗</small>
            </button>
          ))}
        </div>

        <div className="field-grid">
          <label>
            宽度
            <input
              type="number"
              inputMode="numeric"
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
              step="1"
              value={settings.height}
              onChange={(event) => update({ height: Number(event.target.value) })}
            />
          </label>
        </div>

        <dl className="quick-stats">
          <div>
            <dt>总豆子</dt>
            <dd>{totalBeads.toLocaleString()} 颗</dd>
          </div>
          <div>
            <dt>难度</dt>
            <dd>{getDifficulty(settings.width, settings.height)}</dd>
          </div>
          <div>
            <dt>分板</dt>
            <dd>{boardColumns} x {boardRows}</dd>
          </div>
        </dl>
      </section>

      <section className="control-group" aria-labelledby="crop-title">
        <h3 id="crop-title">裁剪模式</h3>
        <div className="option-list">
          <label>
            <input
              type="radio"
              checked={settings.cropMode === "cover"}
              onChange={() => update({ cropMode: "cover" })}
            />
            居中裁剪
          </label>
          <label>
            <input
              type="radio"
              checked={settings.cropMode === "contain"}
              onChange={() => update({ cropMode: "contain" })}
            />
            完整显示
          </label>
          <label>
            <input
              type="radio"
              checked={settings.cropMode === "stretch"}
              onChange={() => update({ cropMode: "stretch" })}
            />
            拉伸填满
          </label>
        </div>
      </section>

      <section className="control-group" aria-labelledby="color-title">
        <h3 id="color-title">颜色数量</h3>
        <div className="segmented-control">
          {maxColorOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className={settings.maxColors === option.value ? "selected" : ""}
              onClick={() => update({ maxColors: option.value })}
            >
              <span>{option.label}</span>
              <small>{option.note}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="control-group" aria-labelledby="display-title">
        <h3 id="display-title">图纸显示</h3>
        <label className="color-field">
          背景色
          <input
            type="color"
            value={settings.backgroundColor}
            onChange={(event) => update({ backgroundColor: event.target.value })}
          />
        </label>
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

      {!validation.ok ? <p className="inline-warning">{validation.message}</p> : null}
      {isDirty ? <p className="inline-note">参数已修改，请重新生成图纸。</p> : null}

      <button
        type="button"
        className="generate-button"
        disabled={!canGenerate || !validation.ok || isGenerating}
        onClick={onGenerate}
      >
        {isGenerating ? "生成中..." : "生成图纸"}
      </button>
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
