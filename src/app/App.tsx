import { useEffect, useMemo, useState } from "react";
import { ColorStatsTable } from "../components/ColorStatsTable";
import { ErrorMessage } from "../components/ErrorMessage";
import { ExportPanel } from "../components/ExportPanel";
import { ImageUploader } from "../components/ImageUploader";
import { PatternPreview } from "../components/PatternPreview";
import { SettingsPanel } from "../components/SettingsPanel";
import { generatePattern } from "../lib/beads/generatePattern";
import { BASE_BEAD_PALETTE } from "../lib/beads/palette";
import { resizeImageToGrid } from "../lib/image/resizeImageToGrid";
import { validateSettings } from "../lib/validation/validateSettings";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";

const defaultSettings: GeneratorSettings = {
  width: 58,
  height: 58,
  maxColors: 32,
  cropMode: "cover",
  backgroundColor: "#ffffff",
  showGrid: true,
  showColorCode: false,
  boardWidth: 29,
  boardHeight: 29,
  dithering: "none"
};

export default function App() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [settings, setSettings] = useState<GeneratorSettings>(defaultSettings);
  const [pattern, setPattern] = useState<BeadPattern | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const settingsValidation = useMemo(() => validateSettings(settings), [settings]);
  const canGenerate = Boolean(imageElement) && settingsValidation.ok;

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleSettingsChange(nextSettings: GeneratorSettings) {
    setSettings(nextSettings);

    if (pattern) {
      setIsDirty(true);
    }
  }

  async function handleGenerate() {
    if (!imageElement) {
      setErrorMessage("请先上传一张图片。");
      return;
    }

    const validation = validateSettings(settings);

    if (!validation.ok) {
      setErrorMessage(validation.message);
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const imageData = resizeImageToGrid(
        imageElement,
        settings.width,
        settings.height,
        settings.cropMode,
        settings.backgroundColor
      );
      const nextPattern = generatePattern(imageData, settings, BASE_BEAD_PALETTE);

      setPattern(nextPattern);
      setIsDirty(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "生成失败，请重试。");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>拼豆图纸生成器</h1>
          <p>上传图片，选择尺寸和颜色数量，在本地浏览器生成可制作的拼豆图纸。</p>
        </div>
      </header>

      <main className="app-layout">
        <section className="panel settings-panel" aria-labelledby="settings-heading">
          <h2 id="settings-heading">上传与参数</h2>
          <ImageUploader
            previewUrl={previewUrl}
            uploadedFile={uploadedFile}
            onLoaded={(file, image, nextPreviewUrl) => {
              setUploadedFile(file);
              setImageElement(image);
              setPreviewUrl(nextPreviewUrl);
              setPattern(null);
              setIsDirty(false);
              setErrorMessage(null);
            }}
            onError={setErrorMessage}
          />
          <SettingsPanel
            settings={settings}
            canGenerate={canGenerate}
            isGenerating={isGenerating}
            isDirty={isDirty}
            onChange={handleSettingsChange}
            onGenerate={() => {
              void handleGenerate();
            }}
          />
        </section>

        <section className="panel preview-panel" aria-labelledby="preview-heading">
          <div className="panel-heading-row">
            <h2 id="preview-heading">图纸预览</h2>
            {pattern ? (
              <span className="status-pill">
                {pattern.width} x {pattern.height} · {pattern.palette.length} 色
              </span>
            ) : null}
          </div>
          <ErrorMessage message={errorMessage} />
          {!settingsValidation.ok ? <ErrorMessage message={settingsValidation.message} /> : null}
          <PatternPreview pattern={pattern} settings={settings} isDirty={isDirty} />
        </section>

        <section className="panel stats-panel" aria-labelledby="stats-heading">
          <h2 id="stats-heading">材料统计与导出</h2>
          <ColorStatsTable pattern={pattern} />
          <ExportPanel pattern={pattern} settings={settings} />
        </section>
      </main>

      <footer className="app-footer">隐私说明：图片仅在本地浏览器处理，不上传服务器。</footer>
    </div>
  );
}
