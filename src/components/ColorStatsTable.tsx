import { useState } from "react";
import { Replace } from "lucide-react";
import type { BeadColor } from "../types/bead";
import type { BeadPattern } from "../types/pattern";

type ColorStatsTableProps = {
  pattern: BeadPattern | null;
  availableColors: BeadColor[];
  selectedColorId: string | null;
  brushColorId: string | null;
  onColorSelect: (colorId: string) => void;
  onReplaceColor: (sourceColorId: string, targetColorId: string) => void;
};

export function ColorStatsTable({
  pattern,
  availableColors,
  selectedColorId,
  brushColorId,
  onColorSelect,
  onReplaceColor
}: ColorStatsTableProps) {
  const [replacingColorId, setReplacingColorId] = useState<string | null>(null);

  if (!pattern) {
    return <p className="muted">上传图片后显示材料清单。</p>;
  }

  const rows = [...pattern.palette]
    .filter((color) => (pattern.colorCounts[color.id] ?? 0) > 0)
    .sort(
      (a, b) =>
        (pattern.colorCounts[b.id] ?? 0) - (pattern.colorCounts[a.id] ?? 0) ||
        a.code.localeCompare(b.code)
    );

  return (
    <div className="stats-stack">
      <dl className="summary-grid">
        <div>
          <dt>实际豆子</dt>
          <dd>{pattern.totalBeads.toLocaleString()}</dd>
        </div>
        <div>
          <dt>板子数量</dt>
          <dd>{pattern.board.total.toLocaleString()}</dd>
        </div>
        <div>
          <dt>留空</dt>
          <dd>{pattern.emptyCells.toLocaleString()}</dd>
        </div>
        <div>
          <dt>分板</dt>
          <dd>{pattern.board.columns} × {pattern.board.rows}</dd>
        </div>
      </dl>

      <div className="color-list" aria-label="颜色明细">
        <div className="color-list-header">
          <span>颜色</span>
          <span>数量</span>
          <span>占比</span>
          <span className="visually-hidden">操作</span>
        </div>
        {rows.map((color) => {
          const count = pattern.colorCounts[color.id] ?? 0;
          const ratio = pattern.totalBeads > 0 ? count / pattern.totalBeads : 0;
          const isReplacing = replacingColorId === color.id;

          return (
            <div
              key={color.id}
              className={[
                "color-list-item",
                selectedColorId === color.id ? "selected-color-row" : "",
                brushColorId === color.id ? "brush-color-row" : ""
              ].filter(Boolean).join(" ")}
            >
              <div className="color-list-row">
                <button
                  type="button"
                  className="color-detail-button"
                  aria-pressed={selectedColorId === color.id}
                  onClick={() => onColorSelect(color.id)}
                >
                  <span
                    className="color-swatch bead-swatch"
                    style={{ backgroundColor: color.hex }}
                    aria-hidden="true"
                  />
                  <span className="color-identity">
                    <strong>{color.code}</strong>
                    <small>{color.hex}{brushColorId === color.id ? " · 当前画笔" : ""}</small>
                  </span>
                </button>
                <span className="color-count">{count.toLocaleString()}</span>
                <span className="color-ratio">{formatPercent(ratio)}</span>
                <button
                  type="button"
                  className="replace-button"
                  title={`替换 ${color.code}`}
                  aria-label={`替换 ${color.code}`}
                  aria-expanded={isReplacing}
                  onClick={() => setReplacingColorId(isReplacing ? null : color.id)}
                >
                  <Replace size={16} aria-hidden="true" />
                </button>
              </div>

              {isReplacing ? (
                <div className="replace-panel">
                  <label>
                    替换为
                    <select
                      autoFocus
                      defaultValue=""
                      onChange={(event) => {
                        if (!event.target.value) return;
                        onReplaceColor(color.id, event.target.value);
                        setReplacingColorId(null);
                      }}
                    >
                      <option value="">选择色号</option>
                      {availableColors
                        .filter((candidate) => candidate.id !== color.id)
                        .map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.code} · {candidate.hex}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(value > 0 && value < 0.01 ? 2 : 1)}%`;
}
