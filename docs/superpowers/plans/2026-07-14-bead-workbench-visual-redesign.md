# Bead Workbench Visual Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有三块白色面板重构为已确认的 A-v3 现代拼豆工作台，同时保留全部生成、编辑、统计、背景处理和导出行为。

**Architecture:** 保持 `App` 继续拥有图片、设置、图纸历史和编辑状态；新增无状态的品牌顶部栏与可复用豆珠标识，现有业务组件只调整语义结构和样式。Canvas 仍是唯一逐格渲染层，只把空豆格从棋盘纹理改为单色填充，算法与统计合同不变。

**Tech Stack:** React 19、TypeScript 5.8、Vite 7、Canvas API、Lucide React、Vitest、react-test-renderer、浏览器截图验收。

## Global Constraints

- 页面第一视口直接呈现工作台，不增加营销介绍区或 Hero。
- 页面工作面 `#E9EEF0`、画布舞台 `#DFE5E7`、顶部栏 `#17272D`、选择强调 `#0E7C76`、主要导出命令 `#EF5A3B`。
- 应用圆角 8px，面板和控件圆角 4-6px，桌面工具图标按钮固定 34x34px，移动端命中区域至少 44x44px，字距始终为 0。
- 图纸外不出现方格或棋盘背景；制作图纸只保留细格线和粗分板线，不显示 B1/B2 等分板文字。
- 不新增豆珠画布模式，不修改采样、轮廓、调色板、背景识别或统计算法。
- 不增加逐格 React DOM，不新增字体请求、图片 CDN、大型依赖、后端或全局状态。
- 保持 PNG、CSV、自动生成、编辑历史、单色查看、颜色替换和移动端内部滚动合同。
- 所有输入保留 label；图标按钮保留 `aria-label`、tooltip、焦点状态和明确禁用状态。

---

## File Structure

### New files

- `src/components/BeadMark.tsx`：纯展示的五珠品牌标识，供顶部栏和空状态复用。
- `src/components/WorkbenchHeader.tsx`：从现有 App 状态派生文件、图纸和本地处理状态。
- `src/tests/WorkbenchHeader.test.tsx`：顶部元数据和无图纸状态测试。
- `src/tests/ColorStatsTable.test.tsx`：材料摘要、豆珠色块和画笔状态测试。

### Modified files

- `src/app/App.tsx`：工作台语义骨架和新顶部栏接线。
- `src/app/App.css`：视觉 token、三栏布局、各组件样式和响应式规则。
- `src/components/EmptyState.tsx`：加入可复用豆珠标识。
- `src/components/ImageUploader.tsx`：上传后改为紧凑缩略图与文件信息。
- `src/components/PatternPreview.tsx`：重排标签、元数据、编辑工具、缩放和底部状态。
- `src/components/ColorStatsTable.tsx`：调整材料摘要和圆形豆珠色块。
- `src/components/ExportPanel.tsx`：明确 PNG 主按钮和 CSV 次按钮。
- `src/lib/export/renderPatternCanvas.ts`：空豆格使用单色填充，不再绘制棋盘纹理。
- `src/tests/ImageUploaderComponent.test.tsx`：紧凑上传摘要测试。
- `src/tests/PatternPreview.test.tsx`：图纸元数据和工具结构测试。
- `src/tests/renderPatternCanvas.test.ts`：单层空格背景测试。
- `src/tests/ExportPanel.test.tsx`：导出按钮层级测试。

---

### Task 1: Workbench shell, bead mark, and status header

**Files:**
- Create: `src/components/BeadMark.tsx`
- Create: `src/components/WorkbenchHeader.tsx`
- Create: `src/tests/WorkbenchHeader.test.tsx`
- Modify: `src/components/EmptyState.tsx`
- Modify: `src/app/App.tsx:1-390`
- Modify: `src/app/App.css:1-155`

**Interfaces:**
- Consumes: `BeadPattern | null`, uploaded file name, `isGenerating` from `App`.
- Produces: `BeadMark({ className? })` and `WorkbenchHeader({ fileName, pattern, isGenerating })`; later tasks rely on `.workbench-header`, `.workbench-layout`, `.settings-rail`, `.canvas-workspace`, and `.materials-rail`.

- [ ] **Step 1: Write the failing header test**

Create `src/tests/WorkbenchHeader.test.tsx`:

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { WorkbenchHeader } from "../components/WorkbenchHeader";
import type { BeadPattern } from "../types/pattern";

describe("WorkbenchHeader", () => {
  test("shows file, pattern metadata, local privacy, and five bead dots", () => {
    const markup = renderToStaticMarkup(
      <WorkbenchHeader fileName="hello-kitty.png" pattern={pattern()} isGenerating={false} />
    );

    expect(markup).toContain("拼豆工作台");
    expect(markup).toContain("hello-kitty.png");
    expect(markup).toContain("58 x 58 · 6 色");
    expect(markup).toContain("自动更新完成");
    expect(markup).toContain("图片仅在本地处理");
    expect(markup.match(/bead-mark-dot/g)).toHaveLength(5);
  });

  test("uses truthful waiting and updating states", () => {
    const waiting = renderToStaticMarkup(
      <WorkbenchHeader fileName={null} pattern={null} isGenerating={false} />
    );
    const updating = renderToStaticMarkup(
      <WorkbenchHeader fileName="source.png" pattern={pattern()} isGenerating />
    );

    expect(waiting).toContain("等待上传图片");
    expect(waiting).not.toContain("自动更新完成");
    expect(updating).toContain("正在更新图纸");
  });
});

function pattern(): BeadPattern {
  return {
    width: 58,
    height: 58,
    cells: [],
    palette: Array.from({ length: 6 }, (_, index) => ({
      id: `c${index}`,
      code: `C${index}`,
      name: `Color ${index}`,
      hex: "#000000",
      rgb: { r: 0, g: 0, b: 0 }
    })),
    colorCounts: {},
    canvasCells: 3364,
    emptyCells: 0,
    totalBeads: 3364,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}
```

- [ ] **Step 2: Run the test and verify the missing component failure**

Run: `npm run test -- src/tests/WorkbenchHeader.test.tsx`

Expected: FAIL because `../components/WorkbenchHeader` does not exist.

- [ ] **Step 3: Implement the bead mark and header**

Create `src/components/BeadMark.tsx`:

```tsx
type BeadMarkProps = { className?: string };

export function BeadMark({ className = "" }: BeadMarkProps) {
  return (
    <span className={["bead-mark", className].filter(Boolean).join(" ")} aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <span className="bead-mark-dot" key={index} />
      ))}
    </span>
  );
}
```

Create `src/components/WorkbenchHeader.tsx`:

```tsx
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
```

Update `EmptyState` to render `<BeadMark className="empty-state-mark" />` before the title.

- [ ] **Step 4: Replace the App shell without moving state**

Import `WorkbenchHeader`, remove the now-unused `ShieldCheck` import from `App.tsx`, replace the old `.app-header`, and use this semantic structure:

```tsx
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
        previewUrl={previewUrl}
        uploadedFile={uploadedFile}
        onLoaded={(file, image, nextPreviewUrl) => {
          setUploadedFile(file);
          setImageElement(image);
          setPreviewUrl(nextPreviewUrl);
          setPatternHistory(null);
          setBackgroundAnalysis(null);
          setSelectedColorId(null);
          setErrorMessage(null);
        }}
        onError={setErrorMessage}
      />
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
      <ErrorMessage message={errorMessage} />
      {!settingsValidation.ok ? <ErrorMessage message={settingsValidation.message} /> : null}
      <PatternPreview
        pattern={pattern}
        previewUrl={previewUrl}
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
```

Do not change `useState`, generation effects, edit callbacks, props, or export wiring.

- [ ] **Step 5: Add the shell/header CSS tokens**

Replace the current top-level panel layout with the exact structural rules below, then retain component-specific declarations for later tasks:

```css
:root {
  color: #17242c;
  background: #e9eef0;
  font-family: Inter, "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  letter-spacing: 0;
}

.app-shell {
  width: min(calc(100% - 24px), 1680px);
  margin: 12px auto 0;
}

.workbench-header {
  min-height: 58px;
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr) 280px;
  align-items: center;
  overflow: hidden;
  border: 1px solid #bcc9ce;
  border-bottom: 0;
  border-radius: 8px 8px 0 0;
  background: #17272d;
  color: #fff;
}

.workbench-layout {
  display: grid;
  grid-template-columns: 270px minmax(520px, 1fr) 280px;
  min-height: calc(100vh - 90px);
  overflow: hidden;
  border: 1px solid #bcc9ce;
  border-radius: 0 0 8px 8px;
  background: #f1f4f5;
  box-shadow: 0 18px 48px rgba(22, 39, 46, 0.12);
}

.workbench-rail { min-width: 0; background: #fff; }
.settings-rail { border-right: 1px solid #d8e0e2; }
.materials-rail { border-left: 1px solid #d8e0e2; }
.canvas-workspace { min-width: 0; background: #f1f4f5; }

.workbench-brand,
.workbench-privacy {
  height: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
}

.workbench-brand { border-right: 1px solid #34454b; }
.workbench-file { min-width: 0; display: grid; justify-items: center; gap: 2px; }
.workbench-file strong,
.workbench-file span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workbench-file strong { font-size: 12px; }
.workbench-file span { color: #bdc8cc; font-size: 10px; }
.workbench-privacy { justify-content: flex-end; border-left: 1px solid #34454b; font-size: 11px; }

.bead-mark { position: relative; width: 26px; height: 26px; flex: 0 0 auto; }
.bead-mark-dot { position: absolute; width: 8px; height: 8px; border: 2px solid rgba(0, 0, 0, 0.12); border-radius: 50%; }
.bead-mark-dot:nth-child(1) { left: 0; top: 8px; background: #f4c63e; }
.bead-mark-dot:nth-child(2) { left: 8px; top: 0; background: #ef5a3b; }
.bead-mark-dot:nth-child(3) { left: 8px; top: 8px; background: #0e7c76; }
.bead-mark-dot:nth-child(4) { left: 16px; top: 8px; background: #2679b9; }
.bead-mark-dot:nth-child(5) { left: 8px; top: 16px; background: #ef5a3b; }
```

- [ ] **Step 6: Run focused and smoke tests**

Run: `npm run test -- src/tests/WorkbenchHeader.test.tsx src/tests/smoke.test.ts`

Expected: both files PASS.

- [ ] **Step 7: Commit Task 1**

```bash
git add src/components/BeadMark.tsx src/components/WorkbenchHeader.tsx src/components/EmptyState.tsx src/app/App.tsx src/app/App.css src/tests/WorkbenchHeader.test.tsx
git commit -m "feat: establish bead workbench shell"
```

---

### Task 2: Compact source summary and settings rail hierarchy

**Files:**
- Modify: `src/components/ImageUploader.tsx:77-150`
- Modify: `src/app/App.css` upload, setting group, segmented control, range, and advanced sections
- Modify: `src/tests/ImageUploaderComponent.test.tsx`
- Verify: `src/tests/SettingsPanel.test.tsx`
- Verify: `src/tests/backgroundSettings.test.tsx`

**Interfaces:**
- Consumes: existing `previewUrl`, `uploadedFile`, upload controller, and `SettingsPanel` props.
- Produces: `.source-summary`, `.source-file-copy`, `.source-change-button`, `.upload-hint`; no callback or settings type changes.

- [ ] **Step 1: Add a failing compact-summary test**

Add to `ImageUploaderComponent.test.tsx`:

```tsx
test("renders a compact source summary after an image is available", async () => {
  await act(async () => {
    renderer = TestRenderer.create(
      <ImageUploader
        previewUrl="blob:preview"
        uploadedFile={new File(["image"], "kitty.png", { type: "image/png" })}
        onLoaded={vi.fn()}
        onError={vi.fn()}
      />
    );
  });

  const summary = renderer.root.findByProps({ className: "source-summary" });
  expect(summary.findByType("img").props.alt).toBe("上传图片预览");
  expect(summary.findByProps({ className: "source-file-name" }).children.join(""))
    .toBe("kitty.png");
  expect(summary.findByProps({ className: "source-change-button" }).children.join(""))
    .toContain("重新选择图片");
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `npm run test -- src/tests/ImageUploaderComponent.test.tsx`

Expected: FAIL because `.source-summary` does not exist.

- [ ] **Step 3: Restructure only the uploader presentation**

Keep the hidden file input and drag handlers unchanged. Replace the visible uploader body with:

```tsx
{previewUrl ? (
  <div className="source-summary">
    <img src={previewUrl} alt="上传图片预览" />
    <div className="source-file-copy">
      <strong className="source-file-name">{uploadedFile?.name}</strong>
      <span>{uploadedFile ? `${(uploadedFile.size / 1024 / 1024).toFixed(2)} MB` : "图片已读取"}</span>
      <button
        type="button"
        className="source-change-button"
        disabled={isLoading}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus size={14} aria-hidden="true" />
        {isLoading ? "读取中..." : "重新选择图片"}
      </button>
    </div>
  </div>
) : (
  <button type="button" className="primary-button" onClick={() => inputRef.current?.click()}>
    <ImagePlus size={18} aria-hidden="true" />
    {isLoading ? "读取中..." : "选择图片"}
  </button>
)}
<p className="upload-hint">支持 JPG / PNG / WEBP，建议上传清晰正方形图片。</p>
```

Keep loading text truthful when replacing an existing image: while `isLoading`, the change button text becomes `读取中...`.

- [ ] **Step 4: Apply the approved rail styling**

Implement these stable dimensions and grouping rules in `App.css`:

```css
.rail-heading {
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid #e0e6e8;
}

.upload-box,
.settings-stack,
.stats-stack,
.export-actions { margin-inline: 16px; }

.source-summary {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}

.source-summary img {
  width: 72px;
  height: 72px;
  object-fit: contain;
  border: 1px solid #d4dee1;
  border-radius: 5px;
  background: #f5f7f8;
}

.control-group { padding: 14px 0; border-top: 1px solid #e3e8ea; }
.choice-grid { padding: 3px; border-radius: 5px; background: #edf2f3; }
.choice-grid button { min-height: 34px; border-color: transparent; }
```

Do not hide width/height inputs, background analysis, cleanup sliders, or grid/code toggles.

- [ ] **Step 5: Run upload and settings regression tests**

Run: `npm run test -- src/tests/ImageUploaderComponent.test.tsx src/tests/ImageUploader.test.ts src/tests/SettingsPanel.test.tsx src/tests/backgroundSettings.test.tsx`

Expected: all four files PASS.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/components/ImageUploader.tsx src/app/App.css src/tests/ImageUploaderComponent.test.tsx
git commit -m "feat: refine source and settings rail"
```

---

### Task 3: Center workspace, pattern metadata, and single-layer empty cells

**Files:**
- Modify: `src/components/PatternPreview.tsx:99-280`
- Modify: `src/lib/export/renderPatternCanvas.ts:1-360`
- Modify: `src/app/App.css` preview toolbar, stage, sheet, and status rules
- Modify: `src/tests/PatternPreview.test.tsx`
- Modify: `src/tests/renderPatternCanvas.test.ts`
- Verify: `src/tests/patternRenderPresets.test.ts`
- Verify: `src/tests/PatternCanvas.test.tsx`

**Interfaces:**
- Consumes: existing `PatternPreviewProps`, `createPreviewRenderOptions`, `renderPatternToCanvas`.
- Produces: `.preview-topline`, `.pattern-meta`, `.preview-tools`, `.canvas-status`; render options and PatternCanvas props remain unchanged.

- [ ] **Step 1: Add failing metadata and flat-empty-cell tests**

Add to `PatternPreview.test.tsx`:

```tsx
test("shows stable pattern metadata beside the view tabs", () => {
  const markup = renderToStaticMarkup(<previewModule.PatternPreview {...props("blob:source")} />);

  expect(markup).toContain('class="pattern-meta"');
  expect(markup).toContain("1 x 1 · 0 色 · 1 x 1 板");
  expect(markup).toContain('class="canvas-status"');
});
```

Add to `renderPatternCanvas.test.ts`:

```ts
test("renders an empty cell as one flat fill instead of a checker pattern", () => {
  const canvas = fakeCanvas();
  const next = pattern(1, 1);
  next.cells = [[{ x: 0, y: 0, colorId: "", code: "", hex: "", isEmpty: true }]];

  renderPatternToCanvas(canvas.element, next, {
    cellSize: 22,
    showGrid: false,
    showColorCode: false,
    showBoardLines: false,
    showBoardLabels: false
  });

  expect(canvas.context.fillRect).toHaveBeenCalledTimes(2);
  expect(canvas.context.fillStyle).toBe("#f4f6f7");
});
```

- [ ] **Step 2: Run tests and verify both new assertions fail**

Run: `npm run test -- src/tests/PatternPreview.test.tsx src/tests/renderPatternCanvas.test.ts`

Expected: FAIL for missing `.pattern-meta`/`.canvas-status` and checker fill count greater than 2.

- [ ] **Step 3: Recompose PatternPreview without changing interactions**

Replace the return block inside the existing pattern branch with this complete structure:

```tsx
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
      {pattern.width} x {pattern.height} · {pattern.palette.length} 色 · {pattern.board.columns} x {pattern.board.rows} 板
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
  <div className="canvas-status" aria-live="polite">
    <span>纯色工作面 · 图纸单层网格</span>
    <span>{isGenerating ? "正在自动更新" : "所有修改已应用"}</span>
  </div>
</div>
```

Keep tab IDs, ARIA relationships, keyboard handlers, `PatternCanvas` props, tool callbacks, zoom range, and loading overlay exactly as before.

- [ ] **Step 4: Replace the empty-cell checker with one flat fill**

Replace `drawEmptyCell` with:

```ts
function drawEmptyCell(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number
): void {
  context.fillStyle = "#f4f6f7";
  context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
}
```

Do not alter color code drawing, board line drawing, hit testing, cell size, or PNG render preset. Because preview and PNG share this renderer, both now use one flat empty-cell treatment and retain the same counts and codes.

- [ ] **Step 5: Implement center workspace CSS**

Use a pure gray stage and white sheet:

```css
.pattern-preview {
  height: 100%;
  display: grid;
  grid-template-rows: 49px auto minmax(0, 1fr) 32px;
  gap: 0;
}

.preview-topline {
  display: flex;
  align-items: end;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid #d8e0e2;
  background: #fff;
}

.preview-tools {
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 12px;
  border-bottom: 1px solid #dce3e5;
  background: #f8fafa;
}

.canvas-stage {
  height: auto;
  min-height: 0;
  border: 0;
  border-radius: 0;
  background: #dfe5e7;
}

.pattern-canvas {
  background: #fff;
  border: 1px solid #c8d3d6;
  box-shadow: 0 8px 24px rgba(22, 39, 46, 0.16);
}
```

Remove checker/grid background declarations from `.canvas-stage`, `.canvas-scroll`, and the page body. Do not add a CSS grid overlay over the Canvas; Canvas remains the only graph grid.

- [ ] **Step 6: Run preview and renderer regression tests**

Run: `npm run test -- src/tests/PatternPreview.test.tsx src/tests/PatternCanvas.test.tsx src/tests/PatternCanvasPerformance.test.tsx src/tests/renderPatternCanvas.test.ts src/tests/patternRenderPresets.test.ts`

Expected: all five files PASS; performance test still confirms no per-cell React DOM.

- [ ] **Step 7: Commit Task 3**

```bash
git add src/components/PatternPreview.tsx src/lib/export/renderPatternCanvas.ts src/app/App.css src/tests/PatternPreview.test.tsx src/tests/renderPatternCanvas.test.ts
git commit -m "feat: focus the pattern workspace"
```

---

### Task 4: Material bead rows and export hierarchy

**Files:**
- Create: `src/tests/ColorStatsTable.test.tsx`
- Modify: `src/components/ColorStatsTable.tsx:38-130`
- Modify: `src/components/ExportPanel.tsx:40-80`
- Modify: `src/tests/ExportPanel.test.tsx`
- Modify: `src/app/App.css` summary, color list, bead swatch, replacement, and export rules

**Interfaces:**
- Consumes: current `BeadPattern`, selected color, brush color, replacement callbacks, and export callbacks.
- Produces: corrected summary labels (`板子数量`, `分板`), `.bead-swatch`, `.export-primary`, `.export-secondary`; no callback changes.

- [ ] **Step 1: Add failing material hierarchy tests**

Create `src/tests/ColorStatsTable.test.tsx`:

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { ColorStatsTable } from "../components/ColorStatsTable";
import type { BeadPattern } from "../types/pattern";

describe("ColorStatsTable presentation", () => {
  test("shows board count, split, bead swatches, and current brush context", () => {
    const nextPattern = pattern();
    const markup = renderToStaticMarkup(
      <ColorStatsTable
        pattern={nextPattern}
        availableColors={nextPattern.palette}
        selectedColorId="black"
        brushColorId="black"
        onColorSelect={vi.fn()}
        onReplaceColor={vi.fn()}
      />
    );

    expect(markup).toContain("板子数量");
    expect(markup).toContain(">4<");
    expect(markup).toContain("分板");
    expect(markup).toContain("2 × 2");
    expect(markup).toContain("bead-swatch");
    expect(markup).toContain("#000000 · 当前画笔");
    expect(markup).toContain('aria-label="替换 H7"');
  });
});

function pattern(): BeadPattern {
  const black = {
    id: "black", code: "H7", name: "Black", hex: "#000000", rgb: { r: 0, g: 0, b: 0 }
  };
  return {
    width: 58,
    height: 58,
    cells: [],
    palette: [black],
    colorCounts: { black: 3000 },
    canvasCells: 3364,
    emptyCells: 364,
    totalBeads: 3000,
    board: { width: 29, height: 29, columns: 2, rows: 2, total: 4 }
  };
}
```

Add to `ExportPanel.test.tsx` after rendering:

```tsx
expect(renderer.root.findAllByType("button")[0].props.className)
  .toContain("export-primary");
expect(renderer.root.findAllByType("button")[1].props.className)
  .toContain("export-secondary");
```

- [ ] **Step 2: Run focused tests and verify presentation failures**

Run: `npm run test -- src/tests/ColorStatsTable.test.tsx src/tests/ExportPanel.test.tsx`

Expected: FAIL for old summary labels, missing bead class, and missing export classes.

- [ ] **Step 3: Update material summary and swatch markup**

Use this 2x2 summary order:

```tsx
<dl className="summary-grid">
  <div><dt>实际豆子</dt><dd>{pattern.totalBeads.toLocaleString()}</dd></div>
  <div><dt>板子数量</dt><dd>{pattern.board.total.toLocaleString()}</dd></div>
  <div><dt>留空</dt><dd>{pattern.emptyCells.toLocaleString()}</dd></div>
  <div><dt>分板</dt><dd>{pattern.board.columns} × {pattern.board.rows}</dd></div>
</dl>
```

Change only the decorative swatch and secondary line inside each color row:

```tsx
<span
  className="color-swatch bead-swatch"
  style={{ backgroundColor: color.hex }}
  aria-hidden="true"
/>
<span className="color-identity">
  <strong>{color.code}</strong>
  <small>{color.hex}{brushColorId === color.id ? " · 当前画笔" : ""}</small>
</span>
```

Keep selection toggling, sort order, percentage formatting, replacement select, and keyboard buttons unchanged.

- [ ] **Step 4: Add explicit export button classes**

Use:

```tsx
<button className="export-button export-primary" ...>...</button>
<button className="export-button export-secondary" ...>...</button>
```

Do not move export state or download functions out of `ExportPanel`.

- [ ] **Step 5: Implement material and export CSS**

```css
.bead-swatch {
  position: relative;
  width: 28px;
  height: 28px;
  border: 3px solid rgba(0, 0, 0, 0.14);
  border-radius: 50%;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.48);
}

.bead-swatch::after {
  content: "";
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12);
}

.export-primary { border-color: #ef5a3b; background: #ef5a3b; color: #fff; }
.export-secondary { border-color: #cad5d8; background: #fff; color: #40515a; }
```

Retain 34x34 replacement icon dimensions, sticky table header, fixed numeric columns, and horizontal overflow inside `.color-list` only.

- [ ] **Step 6: Run focused tests**

Run: `npm run test -- src/tests/ColorStatsTable.test.tsx src/tests/ExportPanel.test.tsx src/tests/countColors.test.ts src/tests/exportCsv.test.ts src/tests/exportPng.test.ts`

Expected: all six files PASS.

- [ ] **Step 7: Commit Task 4**

```bash
git add src/components/ColorStatsTable.tsx src/components/ExportPanel.tsx src/app/App.css src/tests/ColorStatsTable.test.tsx src/tests/ExportPanel.test.tsx
git commit -m "feat: theme material and export rails"
```

---

### Task 5: Responsive polish and complete acceptance

**Files:**
- Modify: `src/app/App.css` media queries and obsolete selector cleanup
- Verify: all `src/tests/*.test.ts` and `src/tests/*.test.tsx`
- Verify: production build output

**Interfaces:**
- Consumes: the class contracts produced by Tasks 1-4.
- Produces: 1260px two-column, 800px single-column, and 560px compact layouts with no page-level horizontal overflow.

- [ ] **Step 1: Implement the three responsive transitions**

Add these layout rules, preserving the detailed component rules above:

```css
@media (max-width: 1260px) {
  .workbench-header { grid-template-columns: 270px minmax(0, 1fr); }
  .workbench-privacy { display: none; }
  .workbench-layout { grid-template-columns: 270px minmax(0, 1fr); }
  .materials-rail { grid-column: 1 / -1; border-left: 0; border-top: 1px solid #d8e0e2; }
  .color-list { max-height: 420px; }
}

@media (max-width: 800px) {
  .app-shell { width: min(calc(100% - 16px), 720px); margin-top: 8px; }
  .workbench-header { grid-template-columns: 1fr auto; }
  .workbench-file { display: none; }
  .workbench-privacy { display: inline-flex; font-size: 0; }
  .workbench-layout { grid-template-columns: minmax(0, 1fr); overflow: visible; }
  .settings-rail, .canvas-workspace, .materials-rail { grid-column: 1; }
  .settings-rail { grid-row: 1; border-right: 0; }
  .canvas-workspace { grid-row: 2; min-height: 620px; }
  .materials-rail { grid-row: 3; }
}

@media (max-width: 560px) {
  .app-shell { width: calc(100% - 16px); }
  .preview-topline { align-items: stretch; flex-direction: column; padding: 0; }
  .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .pattern-meta { padding: 7px 12px; }
  .preview-tools { align-items: stretch; flex-direction: column; }
  .tool-buttons { overflow-x: auto; padding-bottom: 2px; }
  .tool-buttons button { width: 44px; height: 44px; min-width: 44px; min-height: 44px; max-width: 44px; max-height: 44px; }
  .preview-tools-end { width: 100%; }
  .canvas-stage, .empty-state { min-height: 360px; }
  .canvas-scroll { padding: 8px; }
}
```

Delete obsolete `.panel`, `.app-header`, `.brand-lockup`, `.preview-panel`, `.stats-panel`, `.tool-panel`, `.source-preview`, and old media-query declarations once no JSX references remain. Use `rg` to prove no live selector was accidentally removed.

- [ ] **Step 2: Run formatting and static checks**

Run: `git diff --check`

Expected: exit code 0 with no whitespace errors.

Run: `npm run typecheck`

Expected: exit code 0 with no TypeScript errors.

- [ ] **Step 3: Run the complete unit suite**

Run: `npm run test`

Expected: all tests PASS; no skipped or failed files.

- [ ] **Step 4: Build production output**

Run: `npm run build`

Expected: TypeScript project build and Vite production build both exit 0.

- [ ] **Step 5: Start the app for browser QA**

Run: `npm run dev -- --host 127.0.0.1 --port 5174`

Expected: Vite prints `http://127.0.0.1:5174/`. If 5174 is occupied, use the next free port and record it in the final report.

- [ ] **Step 6: Execute visual and interaction acceptance**

Using the browser testing skill, upload `.superpowers/brainstorm/visual-redesign-20260714/content/hello-kitty.png` and inspect 1600x1000, 1280x800, 768x1024, and 390x844:

1. Desktop shows one framed workbench with 270px settings rail, dominant center canvas, and 280px materials rail.
2. Page and stage have no square/checker backgrounds; only the Canvas grid and board separators are visible.
3. Source, overview, and grid tabs work; grid has color codes and no B1/B2 text.
4. Paint, erase, magic, pick, mirror, undo, redo, reset, zoom, color filter, and replacement controls remain operable.
5. Materials show circular bead swatches, code, HEX, count, ratio, current brush, and correct 2x2 summary.
6. PNG includes color codes and board lines without board labels; CSV counts match the edited graph.
7. 390px layout has no page-level horizontal overflow; tools, Canvas, and color table scroll only inside their own containers.
8. No text overlap, clipped buttons, React overlay, console error, or failed local resource appears.

Capture one desktop and one mobile screenshot and inspect the full viewport, not only the Canvas.

- [ ] **Step 7: Commit responsive and QA changes**

```bash
git add src/app/App.css
git commit -m "fix: complete responsive workbench polish"
```

- [ ] **Step 8: Final branch verification**

Run: `git status --short`

Expected: no output.

Run: `git log -5 --oneline`

Expected: the five implementation commits appear above the visual design and plan commits.

Record in the final response: implementation summary, commands and counts, browser viewports checked, dev server URL, commit range, and any residual visual risk.
