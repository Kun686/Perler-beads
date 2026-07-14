import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { ColorStatsTable } from "../components/ColorStatsTable";
import { ErrorMessage } from "../components/ErrorMessage";
import { ExportPanel } from "../components/ExportPanel";
import { ImageUploader, type ImageUploaderHandle } from "../components/ImageUploader";
import { PatternPreview } from "../components/PatternPreview";
import { SettingsPanel } from "../components/SettingsPanel";
import { WorkbenchHeader } from "../components/WorkbenchHeader";
import {
  erasePatternCells,
  floodErasePatternColor,
  isCellEmpty,
  mirrorPatternHorizontally,
  paintPatternCells,
  replacePatternColor
} from "../lib/beads/editPattern";
import { findNearestPerceptualColor } from "../lib/color/lab";
import type { GridPoint } from "../lib/editor/interpolateGridLine";
import { generatePatternFromSamples } from "../lib/beads/generatePattern";
import { getPaletteById } from "../lib/beads/paletteRegistry";
import { processImageToSamples } from "../lib/image/resizeImageToGrid";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";
import {
  applyPatternEdit,
  finishPatternEditGroup,
  redoPatternEdit,
  replacePatternBaseline,
  resetPatternEdits,
  undoPatternEdit,
  type PatternHistoryState
} from "../lib/history/patternHistory";
import { validateSettings } from "../lib/validation/validateSettings";
import type { RgbColor } from "../types/bead";
import type { BeadPattern } from "../types/pattern";
import type { BackgroundAnalysis } from "../types/processing";
import type { GeneratorSettings } from "../types/settings";
import type { PatternTool } from "../types/tools";

type GeneratedOutputActions = {
  setPatternHistory: Dispatch<SetStateAction<PatternHistoryState | null>>;
  setBackgroundAnalysis: Dispatch<SetStateAction<BackgroundAnalysis | null>>;
  setSelectedColorId: Dispatch<SetStateAction<string | null>>;
  setIsGenerating: Dispatch<SetStateAction<boolean>>;
};

export function clearGeneratedOutput({
  setPatternHistory,
  setBackgroundAnalysis,
  setSelectedColorId,
  setIsGenerating
}: GeneratedOutputActions): void {
  setPatternHistory(null);
  setBackgroundAnalysis(null);
  setSelectedColorId(null);
  setIsGenerating(false);
}

export default function App() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [settings, setSettings] = useState<GeneratorSettings>(DEFAULT_GENERATOR_SETTINGS);
  const [patternHistory, setPatternHistory] = useState<PatternHistoryState | null>(null);
  const [backgroundAnalysis, setBackgroundAnalysis] = useState<BackgroundAnalysis | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<PatternTool>("paint");
  const [brushColorId, setBrushColorId] = useState<string | null>(null);
  const nextStrokeGroupIdRef = useRef(1);
  const uploaderRef = useRef<null | ImageUploaderHandle>(null);
  const pattern = patternHistory?.present ?? null;

  const activePalette = useMemo(() => getPaletteById(settings.paletteId), [settings.paletteId]);
  const settingsValidation = useMemo(() => validateSettings(settings), [settings]);
  const mappedBackgroundColor = useMemo(() => {
    if (settings.backgroundMode !== "color") {
      return null;
    }

    const backgroundColor = parseHexColor(settings.backgroundColor);

    return backgroundColor
      ? findNearestPerceptualColor(backgroundColor, activePalette.colors)
      : null;
  }, [activePalette.colors, settings.backgroundColor, settings.backgroundMode]);
  const sourceAspectRatio = useMemo(() => {
    if (!imageElement) {
      return null;
    }

    const sourceWidth = imageElement.naturalWidth || imageElement.width;
    const sourceHeight = imageElement.naturalHeight || imageElement.height;

    return sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : null;
  }, [imageElement]);
  const brushColor = useMemo(
    () =>
      activePalette.colors.find((color) => color.id === brushColorId) ??
      pattern?.palette.find((color) => color.id === brushColorId) ??
      pattern?.palette[0] ??
      activePalette.colors[0] ??
      null,
    [activePalette.colors, brushColorId, pattern?.palette]
  );

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleSettingsChange(nextSettings: GeneratorSettings) {
    if (imageElement && !validateSettings(nextSettings).ok) {
      clearGeneratedOutput({
        setPatternHistory,
        setBackgroundAnalysis,
        setSelectedColorId,
        setIsGenerating
      });
    }

    setSettings(nextSettings);
  }

  useEffect(() => {
    if (!imageElement) {
      setBackgroundAnalysis(null);
      setIsGenerating(false);
      return;
    }

    if (!settingsValidation.ok) {
      clearGeneratedOutput({
        setPatternHistory,
        setBackgroundAnalysis,
        setSelectedColorId,
        setIsGenerating
      });
      return;
    }

    let isCancelled = false;
    setBackgroundAnalysis(null);
    setIsGenerating(true);

    const frameId = requestAnimationFrame(() => {
      try {
        const processed = processImageToSamples(imageElement, settings);
        const nextPattern = generatePatternFromSamples(
          processed.samples,
          settings,
          activePalette.colors
        );

        if (isCancelled) {
          return;
        }

        setPatternHistory((currentHistory) =>
          replacePatternBaseline(currentHistory, nextPattern)
        );
        setBackgroundAnalysis(processed.background);
        setSelectedColorId((currentColorId) =>
          currentColorId && nextPattern.colorCounts[currentColorId] ? currentColorId : null
        );
        setBrushColorId((currentColorId) =>
          nextPattern.palette.some((color) => color.id === currentColorId)
            ? currentColorId
            : nextPattern.palette[0]?.id ?? activePalette.colors[0]?.id ?? null
        );
        setGenerationError(null);
      } catch (error) {
        if (!isCancelled) {
          clearGeneratedOutput({
            setPatternHistory,
            setBackgroundAnalysis,
            setSelectedColorId,
            setIsGenerating
          });
          setGenerationError(error instanceof Error ? error.message : "生成失败，请重试。");
        }
      } finally {
        if (!isCancelled) {
          setIsGenerating(false);
        }
      }
    });

    return () => {
      isCancelled = true;
      cancelAnimationFrame(frameId);
    };
  }, [
    activePalette,
    imageElement,
    settings.backgroundColor,
    settings.boardHeight,
    settings.boardWidth,
    settings.cropMode,
    settings.height,
    settings.imageMode,
    settings.isolatedCleanupCount,
    settings.maxColors,
    settings.backgroundMode,
    settings.backgroundTolerance,
    settings.smallColorMergeCount,
    settings.width,
    settingsValidation.ok
  ]);

  function handleColorSelect(colorId: string) {
    setBrushColorId(colorId);
    setSelectedColorId((currentColorId) => (currentColorId === colorId ? null : colorId));
  }

  function handleReplaceColor(sourceColorId: string, targetColorId: string) {
    const targetColor = activePalette.colors.find((color) => color.id === targetColorId);

    if (!targetColor) {
      return;
    }

    applyEdit((currentPattern) =>
      replacePatternColor(currentPattern, sourceColorId, targetColor)
    );
    setSelectedColorId((currentColorId) =>
      currentColorId === sourceColorId ? targetColor.id : currentColorId
    );
    setBrushColorId((currentColorId) =>
      currentColorId === sourceColorId ? targetColor.id : currentColorId
    );
  }

  function handleCellAction(
    cells: readonly GridPoint[],
    tool: PatternTool,
    groupId: number | null
  ) {
    const firstCell = cells[0];

    if (!firstCell) {
      return;
    }

    if (tool === "pick") {
      const { x, y } = firstCell;
      const cell = pattern?.cells[y]?.[x];

      if (cell && !isCellEmpty(cell)) {
        setBrushColorId(cell.colorId);
        setActiveTool("paint");
      }

      return;
    }

    if (tool === "paint" && !brushColor) {
      return;
    }

    applyEdit((currentPattern) => {
      if (tool === "paint" && brushColor) {
        return paintPatternCells(currentPattern, cells, brushColor);
      }

      if (tool === "erase") {
        return erasePatternCells(currentPattern, cells);
      }

      if (tool === "magic") {
        return floodErasePatternColor(currentPattern, firstCell.x, firstCell.y);
      }

      return currentPattern;
    }, groupId);
  }

  function handleStrokeEnd(groupId: number) {
    setPatternHistory((state) => state ? finishPatternEditGroup(state, groupId) : state);
  }

  function allocateStrokeGroupId(): number {
    return nextStrokeGroupIdRef.current++;
  }

  function handleMirror() {
    applyEdit(mirrorPatternHorizontally);
  }

  function applyEdit(
    transform: (pattern: BeadPattern) => BeadPattern,
    groupId: number | null = null
  ) {
    setPatternHistory((currentHistory) => {
      if (!currentHistory) {
        return currentHistory;
      }

      return applyPatternEdit(currentHistory, transform(currentHistory.present), groupId);
    });
  }

  return (
    <div className="app-shell">
      <WorkbenchHeader
        fileName={uploadedFile?.name ?? null}
        pattern={pattern}
        isGenerating={isGenerating}
      />
      <main className="workbench-layout">
        <aside className="workbench-rail settings-rail" aria-labelledby="settings-heading">
          <div className="rail-heading">
            <h2 id="settings-heading">图像与参数</h2>
            <span>自动生效</span>
          </div>
          <ImageUploader
            ref={uploaderRef}
            previewUrl={previewUrl}
            uploadedFile={uploadedFile}
            onLoaded={(file, image, nextPreviewUrl) => {
              setUploadedFile(file);
              setImageElement(image);
              setPreviewUrl(nextPreviewUrl);
              setPatternHistory(null);
              setBackgroundAnalysis(null);
              setSelectedColorId(null);
              setUploadError(null);
              setGenerationError(null);
            }}
            onError={setUploadError}
          />
          {uploadError ? (
            <div className="upload-error-region">
              <ErrorMessage message={uploadError} />
            </div>
          ) : null}
          <SettingsPanel
            settings={settings}
            isGenerating={isGenerating}
            sourceAspectRatio={sourceAspectRatio}
            backgroundAnalysis={backgroundAnalysis}
            mappedBackgroundColor={mappedBackgroundColor}
            onChange={handleSettingsChange}
          />
        </aside>

        <section className="canvas-workspace" aria-labelledby="preview-heading">
          <h2 id="preview-heading" className="visually-hidden">图纸工作区</h2>
          <ErrorMessage message={generationError} />
          {!settingsValidation.ok ? <ErrorMessage message={settingsValidation.message} /> : null}
          <PatternPreview
            pattern={pattern}
            previewUrl={previewUrl}
            fileName={uploadedFile?.name ?? null}
            isGenerating={isGenerating}
            settings={settings}
            activeTool={activeTool}
            brushColor={brushColor}
            visibleColorId={selectedColorId}
            onToolChange={setActiveTool}
            onMirror={handleMirror}
            canUndo={Boolean(patternHistory?.past.length)}
            canRedo={Boolean(patternHistory?.future.length)}
            canReset={Boolean(patternHistory && patternHistory.present !== patternHistory.baseline)}
            onUndo={() => setPatternHistory((state) => (state ? undoPatternEdit(state) : state))}
            onRedo={() => setPatternHistory((state) => (state ? redoPatternEdit(state) : state))}
            onReset={() => setPatternHistory((state) => (state ? resetPatternEdits(state) : state))}
            onCellAction={handleCellAction}
            onStrokeEnd={handleStrokeEnd}
            allocateStrokeGroupId={allocateStrokeGroupId}
            onSelectImage={() => uploaderRef.current?.openFilePicker()}
          />
        </section>

        <aside className="workbench-rail materials-rail" aria-labelledby="stats-heading">
          <div className="rail-heading">
            <h2 id="stats-heading">材料清单</h2>
            <span>{pattern ? `${pattern.palette.length} 色` : "未生成"}</span>
          </div>
          <ColorStatsTable
            pattern={pattern}
            availableColors={activePalette.colors}
            selectedColorId={selectedColorId}
            brushColorId={brushColor?.id ?? null}
            onColorSelect={handleColorSelect}
            onReplaceColor={handleReplaceColor}
          />
          <ExportPanel pattern={pattern} settings={settings} />
        </aside>
      </main>

      <footer className="app-footer">图纸与材料清单均在当前浏览器生成。</footer>
    </div>
  );
}

function parseHexColor(value: string): RgbColor | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(value);

  if (!match) {
    return null;
  }

  const hex = match[1];

  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16)
  };
}
