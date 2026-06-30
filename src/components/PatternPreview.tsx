import { useState } from "react";
import { EmptyState } from "./EmptyState";
import { PatternCanvas } from "./PatternCanvas";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";

type PatternPreviewProps = {
  pattern: BeadPattern | null;
  settings: GeneratorSettings;
  isDirty: boolean;
};

export function PatternPreview({ pattern, settings, isDirty }: PatternPreviewProps) {
  const [view, setView] = useState<"overview" | "grid">("grid");
  const [zoom, setZoom] = useState(100);

  if (!pattern) {
    return (
      <EmptyState
        title="还没有图纸"
        description="上传图片并点击生成后，这里会显示拼豆预览和制作网格。"
      />
    );
  }

  return (
    <div className="pattern-preview">
      <div className="preview-toolbar">
        <div className="tabs" role="tablist" aria-label="图纸视图">
          <button
            type="button"
            role="tab"
            aria-selected={view === "overview"}
            className={view === "overview" ? "selected" : ""}
            onClick={() => setView("overview")}
          >
            效果预览
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "grid"}
            className={view === "grid" ? "selected" : ""}
            onClick={() => setView("grid")}
          >
            制作图纸
          </button>
        </div>

        <label className="zoom-control">
          缩放
          <input
            type="range"
            min="50"
            max="160"
            step="10"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          />
          <span>{zoom}%</span>
        </label>
      </div>

      {isDirty ? <p className="inline-note">当前显示的是上一次生成结果。</p> : null}

      <div className="canvas-scroll">
        <PatternCanvas
          pattern={pattern}
          mode={view}
          showGrid={settings.showGrid}
          showColorCode={settings.showColorCode}
          zoom={zoom}
        />
      </div>
    </div>
  );
}
