import { useState } from "react";
import {
  Eraser,
  FlipHorizontal2,
  Paintbrush,
  Pipette,
  Redo2,
  RotateCcw,
  Undo2,
  WandSparkles
} from "lucide-react";
import { EmptyState } from "./EmptyState";
import { PatternCanvas } from "./PatternCanvas";
import type { BeadColor } from "../types/bead";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";
import type { PatternTool } from "../types/tools";

type PatternPreviewProps = {
  pattern: BeadPattern | null;
  previewUrl: string | null;
  isGenerating: boolean;
  settings: GeneratorSettings;
  activeTool: PatternTool;
  brushColor: BeadColor | null;
  visibleColorId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  onToolChange: (tool: PatternTool) => void;
  onMirror: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onCellAction: (x: number, y: number) => void;
};

const tools = [
  { id: "paint" as const, label: "画笔", icon: Paintbrush },
  { id: "erase" as const, label: "橡皮", icon: Eraser },
  { id: "magic" as const, label: "魔棒", icon: WandSparkles },
  { id: "pick" as const, label: "取色", icon: Pipette }
];

export function PatternPreview({
  pattern,
  previewUrl,
  isGenerating,
  settings,
  activeTool,
  brushColor,
  visibleColorId,
  canUndo,
  canRedo,
  canReset,
  onToolChange,
  onMirror,
  onUndo,
  onRedo,
  onReset,
  onCellAction
}: PatternPreviewProps) {
  const [view, setView] = useState<"source" | "overview" | "grid">("overview");
  const [zoom, setZoom] = useState(100);

  if (!pattern) {
    return (
      <EmptyState
        title={isGenerating ? "正在生成图纸" : "上传图片开始制作"}
        description={isGenerating ? "正在分析轮廓与主色。" : "图纸会在图片读取后自动生成。"}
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
            aria-selected={view === "source"}
            disabled={!previewUrl}
            className={view === "source" ? "selected" : ""}
            onClick={() => setView("source")}
          >
            原图
          </button>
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

        {view !== "source" ? (
          <label className="zoom-control">
            <span>缩放</span>
            <input
              type="range"
              min="50"
              max="160"
              step="10"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
            <output>{zoom}%</output>
          </label>
        ) : null}
      </div>

      {view !== "source" ? (
        <div className="tool-panel" aria-label="图纸编辑工具">
          <div className="tool-buttons">
            {tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  className={activeTool === tool.id ? "selected" : ""}
                  title={tool.label}
                  aria-label={tool.label}
                  aria-pressed={activeTool === tool.id}
                  onClick={() => onToolChange(tool.id)}
                >
                  <Icon size={18} aria-hidden="true" />
                </button>
              );
            })}
            <span className="tool-divider" aria-hidden="true" />
            <IconButton label="左右镜像" onClick={onMirror} icon={FlipHorizontal2} />
            <IconButton label="撤销" disabled={!canUndo} onClick={onUndo} icon={Undo2} />
            <IconButton label="重做" disabled={!canRedo} onClick={onRedo} icon={Redo2} />
            <IconButton label="恢复自动结果" disabled={!canReset} onClick={onReset} icon={RotateCcw} />
          </div>

          <div className="active-brush">
            <span
              className="color-swatch"
              style={{ backgroundColor: brushColor?.hex ?? "#ffffff" }}
              aria-hidden="true"
            />
            <span>{brushColor?.code ?? "未选颜色"}</span>
            {visibleColorId ? <span className="filter-note">单色查看</span> : null}
          </div>
        </div>
      ) : null}

      <div className={`canvas-stage ${view === "source" ? "source-stage" : ""}`}>
        {view === "source" && previewUrl ? (
          <img className="source-stage-image" src={previewUrl} alt="上传原图" />
        ) : (
          <div className="canvas-scroll">
            <PatternCanvas
              pattern={pattern}
              mode={view === "grid" ? "grid" : "overview"}
              showGrid={settings.showGrid}
              showColorCode={settings.showColorCode}
              zoom={zoom}
              visibleColorId={visibleColorId}
              activeTool={activeTool}
              onCellAction={onCellAction}
            />
          </div>
        )}
        {isGenerating ? <div className="canvas-processing">正在更新...</div> : null}
      </div>
    </div>
  );
}

type IconButtonProps = {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  icon: typeof Undo2;
};

function IconButton({ label, disabled = false, onClick, icon: Icon }: IconButtonProps) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
