import { downloadMaterialsCsv } from "../lib/export/exportCsv";
import { downloadPatternPng } from "../lib/export/exportPng";
import type { BeadPattern } from "../types/pattern";
import type { GeneratorSettings } from "../types/settings";

type ExportPanelProps = {
  pattern: BeadPattern | null;
  settings: GeneratorSettings;
};

export function ExportPanel({ pattern, settings }: ExportPanelProps) {
  return (
    <div className="export-actions">
      <button
        type="button"
        disabled={!pattern}
        onClick={() => {
          if (pattern) downloadPatternPng(pattern, settings);
        }}
      >
        下载 PNG 图纸
      </button>
      <button
        type="button"
        disabled={!pattern}
        onClick={() => {
          if (pattern) downloadMaterialsCsv(pattern);
        }}
      >
        下载 CSV 材料清单
      </button>
    </div>
  );
}
