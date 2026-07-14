import { ShieldCheck } from "lucide-react";
import type { BeadPattern } from "../types/pattern";
import { BeadMark } from "./BeadMark";

type WorkbenchHeaderProps = {
  fileName: string | null;
  pattern: BeadPattern | null;
  isGenerating: boolean;
};

export function WorkbenchHeader({ fileName, pattern, isGenerating }: WorkbenchHeaderProps) {
  const metadata = pattern
    ? `${pattern.width} x ${pattern.height} · ${pattern.palette.length} 色`
    : "等待上传图片";
  const status = isGenerating ? "正在更新图纸" : pattern ? "自动更新完成" : null;

  return (
    <header className="workbench-header">
      <div className="workbench-brand">
        <BeadMark />
        <strong>拼豆工作台</strong>
      </div>
      <div className="workbench-file" aria-live="polite">
        <strong>{fileName ?? "新图纸"}</strong>
        <span>{metadata}{status ? ` · ${status}` : ""}</span>
      </div>
      <span className="workbench-privacy">
        <ShieldCheck size={16} aria-hidden="true" />
        图片仅在本地处理
      </span>
    </header>
  );
}
