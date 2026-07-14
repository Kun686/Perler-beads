import { useRef, useState } from "react";
import { downloadMaterialsCsv } from "../lib/export/exportCsv";
import { downloadPatternPng } from "../lib/export/exportPng";
import { FileDown, ImageDown } from "lucide-react";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";

type ExportPanelProps = {
  pattern: BeadPattern | null;
  settings: GeneratorSettings;
};

export function ExportPanel({ pattern, settings }: ExportPanelProps) {
  const [isPngExporting, setIsPngExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const pngExportingRef = useRef(false);

  async function handlePngExport(): Promise<void> {
    if (!pattern || pngExportingRef.current) {
      return;
    }

    pngExportingRef.current = true;
    setIsPngExporting(true);
    setExportError(null);

    try {
      await downloadPatternPng(pattern, settings);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "PNG 导出失败，请重试。");
    } finally {
      pngExportingRef.current = false;
      setIsPngExporting(false);
    }
  }

  function handleCsvExport(): void {
    if (!pattern) {
      return;
    }

    setExportError(null);

    try {
      downloadMaterialsCsv(pattern);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "CSV 导出失败，请重试。");
    }
  }

  return (
    <div className="export-actions">
      <button
        type="button"
        className="export-button export-primary"
        disabled={!pattern || isPngExporting}
        onClick={handlePngExport}
      >
        <ImageDown size={18} aria-hidden="true" />
        下载 PNG 图纸
      </button>
      <button
        type="button"
        className="export-button export-secondary"
        disabled={!pattern}
        onClick={handleCsvExport}
      >
        <FileDown size={18} aria-hidden="true" />
        下载 CSV 材料清单
      </button>
      {exportError ? <p className="export-error" role="alert">{exportError}</p> : null}
    </div>
  );
}
