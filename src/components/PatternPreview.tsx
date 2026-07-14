import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
import type { GridPoint } from "../lib/editor/interpolateGridLine";
import { ErrorMessage } from "./ErrorMessage";

type PatternPreviewProps = {
  pattern: BeadPattern | null;
  previewUrl: string | null;
  fileName: string | null;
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
  onCellAction: (
    cells: readonly GridPoint[],
    tool: PatternTool,
    groupId: number | null
  ) => void;
  onStrokeEnd: (groupId: number) => void;
  allocateStrokeGroupId: () => number;
  onSelectImage: () => void;
};

const tools = [
  { id: "paint" as const, label: "画笔", icon: Paintbrush },
  { id: "erase" as const, label: "橡皮", icon: Eraser },
  { id: "magic" as const, label: "魔棒", icon: WandSparkles },
  { id: "pick" as const, label: "取色", icon: Pipette }
];

type PreviewView = "source" | "overview" | "grid";

const previewTabs: Array<{ view: PreviewView; label: string; id: string }> = [
  { view: "source", label: "原图", id: "pattern-view-source-tab" },
  { view: "overview", label: "效果预览", id: "pattern-view-overview-tab" },
  { view: "grid", label: "制作图纸", id: "pattern-view-grid-tab" }
];

const previewPanelId = "pattern-view-panel";

export function getNextEnabledTabIndex(
  currentIndex: number,
  key: string,
  enabledTabs: readonly boolean[]
): number | null {
  const enabledIndices = enabledTabs.flatMap((enabled, index) => enabled ? [index] : []);

  if (enabledIndices.length === 0) {
    return null;
  }

  if (key === "Home") {
    return enabledIndices[0];
  }

  if (key === "End") {
    return enabledIndices[enabledIndices.length - 1];
  }

  if (key !== "ArrowLeft" && key !== "ArrowRight") {
    return null;
  }

  const direction = key === "ArrowRight" ? 1 : -1;

  for (let step = 1; step <= enabledTabs.length; step += 1) {
    const candidate = (currentIndex + direction * step + enabledTabs.length) % enabledTabs.length;

    if (enabledTabs[candidate]) {
      return candidate;
    }
  }

  return null;
}

export function PatternPreview({
  pattern,
  previewUrl,
  fileName,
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
  onCellAction,
  onStrokeEnd,
  allocateStrokeGroupId,
  onSelectImage
}: PatternPreviewProps) {
  const [view, setView] = useState<PreviewView>("overview");
  const [zoom, setZoom] = useState(100);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const activeView = view === "source" && !previewUrl ? "overview" : view;

  useEffect(() => {
    if (view === "source" && !previewUrl) {
      setView("overview");
      tabButtons.current[1]?.focus();
    }
  }, [previewUrl, view]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    const nextIndex = getNextEnabledTabIndex(
      currentIndex,
      event.key,
      previewTabs.map(({ view: tabView }) => tabView !== "source" || Boolean(previewUrl))
    );

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    setView(previewTabs[nextIndex].view);
    tabButtons.current[nextIndex]?.focus();
  }

  if (!pattern) {
    return (
      <EmptyState
        title={isGenerating ? "正在生成图纸" : "上传图片开始制作"}
        description={isGenerating ? "正在分析轮廓与主色。" : "图纸会在图片读取后自动生成。"}
        actionLabel={isGenerating ? undefined : "选择图片"}
        onAction={isGenerating ? undefined : onSelectImage}
      />
    );
  }

  return (
    <div className="pattern-preview">
      <div className="preview-topline">
        <div className="tabs" role="tablist" aria-label="图纸视图">
          {previewTabs.map((tab, index) => {
            const isActive = activeView === tab.view;
            const isDisabled = tab.view === "source" && !previewUrl;

            return (
              <button
                key={tab.view}
                id={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={previewPanelId}
                tabIndex={isActive ? 0 : -1}
                disabled={isDisabled}
                className={isActive ? "selected" : ""}
                ref={(element) => { tabButtons.current[index] = element; }}
                onClick={() => setView(tab.view)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="pattern-meta">
          <span className="pattern-dimensions">
            {pattern.width} x {pattern.height} · {pattern.palette.length} 色 · {pattern.board.columns} x {pattern.board.rows} 板
          </span>
          {fileName ? <span className="pattern-file-name" title={fileName}>{fileName}</span> : null}
        </span>
      </div>
      {activeView !== "source" ? (
        <div className="preview-tools" aria-label="图纸编辑工具">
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
          <div className="preview-tools-end">
            <div className="active-brush">
              <span
                className="color-swatch"
                style={{ backgroundColor: brushColor?.hex ?? "#ffffff" }}
                aria-hidden="true"
              />
              <span>{brushColor?.code ?? "未选颜色"}</span>
              {visibleColorId ? <span className="filter-note">单色查看</span> : null}
            </div>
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
          </div>
        </div>
      ) : null}
      <div className="preview-stage-region">
        {activeView !== "source" ? <ErrorMessage message={canvasError} /> : null}
        <div
          className={`canvas-stage ${activeView === "source" ? "source-stage" : ""}`}
          id={previewPanelId}
          role="tabpanel"
          aria-labelledby={previewTabs.find((tab) => tab.view === activeView)?.id}
        >
          {activeView === "source" && previewUrl ? (
            <img className="source-stage-image" src={previewUrl} alt="上传原图" />
          ) : (
            <div className="canvas-scroll">
              <PatternCanvas
                pattern={pattern}
                mode={activeView === "grid" ? "grid" : "overview"}
                showGrid={settings.showGrid}
                showColorCode={settings.showColorCode}
                zoom={zoom}
                visibleColorId={visibleColorId}
                activeTool={activeTool}
                onCellAction={onCellAction}
                onStrokeEnd={onStrokeEnd}
                allocateStrokeGroupId={allocateStrokeGroupId}
                onRenderError={setCanvasError}
              />
            </div>
          )}
          {isGenerating ? <div className="canvas-processing">正在更新...</div> : null}
        </div>
      </div>
      <div className="canvas-status" aria-live="polite">
        <span>纯色工作面 · 图纸单层网格</span>
        <span className={canvasError ? "canvas-status-error" : undefined}>
          {canvasError
            ? "图纸渲染失败，请根据提示重试"
            : isGenerating
              ? "正在自动更新"
              : "所有修改已应用"}
        </span>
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
