import { Circle, CircleOff, Image as ImageIcon, Palette } from "lucide-react";
import type { BeadColor } from "../types/bead";
import type { BackgroundAnalysis } from "../types/processing";
import type { BackgroundMode, BackgroundTolerance } from "../types/settings";

type BackgroundSettingsProps = {
  mode: BackgroundMode;
  tolerance: BackgroundTolerance;
  color: string;
  analysis: BackgroundAnalysis | null;
  mappedColor: BeadColor | null;
  onChange: (partial: {
    backgroundMode?: BackgroundMode;
    backgroundTolerance?: BackgroundTolerance;
    backgroundColor?: string;
  }) => void;
};

const modes: Array<{
  value: BackgroundMode;
  label: string;
  Icon: typeof ImageIcon;
}> = [
  { value: "preserve", label: "保留原背景", Icon: ImageIcon },
  { value: "empty", label: "背景留空", Icon: CircleOff },
  { value: "white-beads", label: "填充白豆", Icon: Circle },
  { value: "color", label: "指定豆色", Icon: Palette }
];

const tolerances: Array<{ value: BackgroundTolerance; label: string }> = [
  { value: "conservative", label: "保守" },
  { value: "balanced", label: "标准" },
  { value: "broad", label: "宽泛" }
];

export function BackgroundSettings({
  mode,
  tolerance,
  color,
  analysis,
  mappedColor,
  onChange
}: BackgroundSettingsProps) {
  return (
    <section className="control-group background-settings" aria-labelledby="background-title">
      <h3 id="background-title">背景处理</h3>

      <div className="background-mode-grid" role="radiogroup" aria-label="背景处理方式">
        {modes.map(({ value, label, Icon }) => {
          const isSelected = mode === value;

          return (
            <button
              key={value}
              type="button"
              className={`background-mode-button ${isSelected ? "selected" : ""}`}
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange({ backgroundMode: value })}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {mode !== "preserve" ? (
        <div className="background-tolerance" role="group" aria-label="背景识别范围">
          {tolerances.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={tolerance === value ? "selected" : ""}
              aria-pressed={tolerance === value}
              onClick={() => onChange({ backgroundTolerance: value })}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {mode === "color" ? (
        <div className="background-color-control">
          <label htmlFor="background-color">最终豆色</label>
          <div className="background-color-value">
            <input
              id="background-color"
              type="color"
              value={color}
              aria-label="最终豆色"
              onChange={(event) => onChange({ backgroundColor: event.target.value })}
            />
            <output>{color.toUpperCase()}</output>
          </div>
        </div>
      ) : null}

      <div className="background-analysis-summary" role="status">
        {mode === "preserve"
          ? "未修改原图背景"
          : analysis
            ? `识别背景 ${analysis.backgroundCells} 格 · 保留主体 ${analysis.foregroundCells} 格`
            : "上传图片后显示背景识别结果"}
      </div>

      {analysis && analysis.confidence < 0.45 ? (
        <p className="background-analysis-warning">
          背景较复杂，建议使用保守识别或保留原背景
        </p>
      ) : null}

      {mode === "color" && mappedColor ? (
        <div className="background-mapped-color">
          <span
            className="color-swatch"
            style={{ backgroundColor: mappedColor.hex }}
            aria-hidden="true"
          />
          <span>最终豆色 {mappedColor.code} · {mappedColor.hex}</span>
        </div>
      ) : null}
    </section>
  );
}
