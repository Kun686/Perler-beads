# Unified Background Mask And Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a shared local background-mask pipeline for cartoon and photo generation, expose four accurate background modes, and polish the editor workbench into a deployment-ready desktop/mobile experience.

**Architecture:** Image drawing, per-cell feature extraction, background analysis, sampling, and background-mode application become separate deterministic stages. Both cartoon and photo modes produce `GridSample[][]` and call `generatePatternFromSamples`; React stores only the final pattern and a compact background summary. UI changes are isolated in a focused background control component and existing workbench layout styles.

**Tech Stack:** Vite 7, React 19, TypeScript 5.8, Canvas API, Lucide React, Vitest 3, browser QA through the existing Chrome/Playwright fallback.

## Global Constraints

- Keep all image processing local in the browser; no uploads, backend, OpenCV/WASM, or AI service.
- Keep `user-card-221` as the only purchasing palette and do not invent brand color data.
- Keep processing deterministic and O(width * height) for the maximum 150x150 production size.
- Keep the existing editor history, color replacement, mirror, PNG, and CSV contracts working.
- Effect preview hides board lines; production grid and PNG show board lines without B1/B2 labels; PNG shows cell color codes.
- Use Canvas for pattern rendering; never create one DOM element per bead.
- Background modes are exactly `preserve`, `empty`, `white-beads`, and `color`.
- Background tolerance labels are exactly `conservative`, `balanced`, and `broad`; default is `balanced`.
- Desktop QA viewports: 1440x1000 and 1024x768. Mobile QA viewport: 390x844.
- Required final commands: `npm run typecheck`, `npm run test`, `npm run build`.

---

## File Map

- Create `src/lib/image/backgroundAnalysis.ts`: pure edge model, hysteresis flood fill, mask metadata, and mode application.
- Create `src/components/BackgroundSettings.tsx`: four background modes, tolerance selector, mapped bead preview, and analysis summary.
- Create `src/tests/backgroundAnalysis.test.ts`: deterministic mask and mode regressions.
- Modify `src/types/settings.ts`: background mode and tolerance contracts; remove duplicate `removeBackground` state.
- Modify `src/types/processing.ts`: background cell features, analysis, and processed sample result types.
- Modify `src/lib/settings/generatorPresets.ts`: default mode and tolerance.
- Modify `src/lib/image/cartoonSampling.ts`: produce honest color/outline candidates without deciding whole-image background connectivity.
- Modify `src/lib/image/resizeImageToGrid.ts`: transparent oversampled drawing, cartoon/photo sampling, background analysis, compatibility wrappers.
- Modify `src/lib/beads/generatePattern.ts`: continue consuming prepared samples; preserve compatibility `ImageData` entry point.
- Modify `src/app/App.tsx`: one unified processing path and background summary state.
- Modify `src/components/SettingsPanel.tsx`: delegate background UI and reorder controls by workflow.
- Modify `src/app/App.css`: workbench polish, stable dimensions, responsive background controls, no nested cards.
- Modify existing tests under `src/tests/` for the new settings contract and pipeline parity.
- Modify `README.md`: document four modes, tolerance behavior, privacy, and current limits.

---

### Task 1: Settings Contract And Defaults

**Files:**
- Modify: `src/types/settings.ts`
- Modify: `src/lib/settings/generatorPresets.ts`
- Modify: `src/lib/validation/validateSettings.ts`
- Modify: `src/app/App.tsx`
- Test: `src/tests/generatorPresets.test.ts`
- Test: `src/tests/generatePattern.test.ts`
- Test: `src/tests/patternPipeline.test.ts`

**Interfaces:**
- Produces: `BackgroundMode`, `BackgroundTolerance`, and `GeneratorSettings.backgroundTolerance`.
- Removes: `GeneratorSettings.removeBackground`; all later tasks derive removal from `backgroundMode === "empty"`.

- [ ] **Step 1: Write failing settings tests**

Add these assertions to `src/tests/generatorPresets.test.ts`:

```ts
test("uses the balanced unified background defaults", () => {
  expect(DEFAULT_GENERATOR_SETTINGS.backgroundMode).toBe("white-beads");
  expect(DEFAULT_GENERATOR_SETTINGS.backgroundTolerance).toBe("balanced");
  expect("removeBackground" in DEFAULT_GENERATOR_SETTINGS).toBe(false);
});
```

Update shared test settings objects so they use `backgroundTolerance: "balanced"` and no `removeBackground` property.

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```bash
npm run test -- src/tests/generatorPresets.test.ts src/tests/generatePattern.test.ts src/tests/patternPipeline.test.ts
```

Expected: TypeScript/Vitest failures because `backgroundTolerance` does not exist and `removeBackground` is still required.

- [ ] **Step 3: Implement the settings contract**

Use this exact public contract in `src/types/settings.ts`:

```ts
export type BackgroundMode = "preserve" | "empty" | "white-beads" | "color";
export type BackgroundTolerance = "conservative" | "balanced" | "broad";

export type GeneratorSettings = {
  width: number;
  height: number;
  paletteId: string;
  maxColors: MaxColors;
  cropMode: CropMode;
  backgroundColor: string;
  imageMode: ImageMode;
  colorDetail: ColorDetail;
  backgroundMode: BackgroundMode;
  backgroundTolerance: BackgroundTolerance;
  samplingMode: SamplingMode;
  colorMergeThreshold: number;
  smallColorMergeCount: number;
  isolatedCleanupCount: number;
  showGrid: boolean;
  showColorCode: boolean;
  boardWidth: number;
  boardHeight: number;
  dithering: DitheringMode;
};
```

Set `backgroundTolerance: "balanced"` in `DEFAULT_GENERATOR_SETTINGS`. Validate membership with a `Set<BackgroundTolerance>` and return `背景识别范围无效。` for invalid input.

- [ ] **Step 4: Run focused tests and typecheck**

Run:

```bash
npm run test -- src/tests/generatorPresets.test.ts src/tests/generatePattern.test.ts src/tests/patternPipeline.test.ts
npm run typecheck
```

Expected: all focused tests pass and typecheck reports no stale `removeBackground` reads outside the App/image code intentionally handled in later tasks. If typecheck exposes those reads, update them to derive from `backgroundMode` without adding a compatibility boolean.

- [ ] **Step 5: Commit**

```bash
git add src/types/settings.ts src/lib/settings/generatorPresets.ts src/lib/validation/validateSettings.ts src/app/App.tsx src/tests/generatorPresets.test.ts src/tests/generatePattern.test.ts src/tests/patternPipeline.test.ts
git commit -m "Define unified background settings"
```

---

### Task 2: Pure Background Analysis Core

**Files:**
- Create: `src/lib/image/backgroundAnalysis.ts`
- Modify: `src/types/processing.ts`
- Create: `src/tests/backgroundAnalysis.test.ts`

**Interfaces:**
- Consumes: `RgbColor`, `BackgroundMode`, and `BackgroundTolerance`.
- Produces:

```ts
export type BackgroundCellFeature = {
  rgb: RgbColor;
  transparentCoverage: number;
  outlineCoverage: number;
  saturatedCoverage: number;
};

export type BackgroundAnalysis = {
  mask: boolean[][];
  detectedColor: RgbColor;
  confidence: number;
  backgroundCells: number;
  foregroundCells: number;
};

export function analyzeBackground(
  cells: BackgroundCellFeature[][],
  tolerance: BackgroundTolerance
): BackgroundAnalysis;
```

- [ ] **Step 1: Write failing transparent, gradient, enclosure, and edge-contact tests**

Create `src/tests/backgroundAnalysis.test.ts` with helpers that build feature grids. Required assertions:

```ts
test("marks transparent edge-connected cells as background", () => {
  const grid = featureGrid(7, 7, whiteFeature({ transparentCoverage: 1 }));
  const result = analyzeBackground(grid, "balanced");
  expect(result.backgroundCells).toBe(49);
  expect(result.mask.every((row) => row.every(Boolean))).toBe(true);
});

test("grows through a smooth colored gradient", () => {
  const grid = Array.from({ length: 9 }, (_, y) =>
    Array.from({ length: 9 }, () =>
      feature({ r: 205 - y * 4, g: 235 - y * 3, b: 248 - y * 2 })
    )
  );
  const result = analyzeBackground(grid, "balanced");
  expect(result.backgroundCells).toBe(81);
});

test("does not cross a closed dark outline into enclosed white", () => {
  const grid = enclosedWhiteFeatureGrid();
  const result = analyzeBackground(grid, "balanced");
  expect(result.mask[0][0]).toBe(true);
  expect(result.mask[3][3]).toBe(false);
});

test("does not classify a saturated subject touching one edge as background", () => {
  const grid = subjectTouchingTopEdgeGrid();
  const result = analyzeBackground(grid, "balanced");
  expect(result.mask[0][3]).toBe(false);
  expect(result.mask[6][0]).toBe(true);
});

test("tolerance masks are monotonic", () => {
  const grid = noisyBackgroundGrid();
  const conservative = analyzeBackground(grid, "conservative").backgroundCells;
  const balanced = analyzeBackground(grid, "balanced").backgroundCells;
  const broad = analyzeBackground(grid, "broad").backgroundCells;
  expect(conservative).toBeLessThanOrEqual(balanced);
  expect(balanced).toBeLessThanOrEqual(broad);
});
```

- [ ] **Step 2: Run the new test and verify RED**

Run `npm run test -- src/tests/backgroundAnalysis.test.ts`.

Expected: FAIL because `backgroundAnalysis.ts` and exported processing types do not exist.

- [ ] **Step 3: Implement robust edge clustering and hysteresis flood fill**

Implement `analyzeBackground` with these constants:

```ts
const THRESHOLDS = {
  conservative: { strong: 5, weak: 10, local: 5 },
  balanced: { strong: 8, weak: 18, local: 8 },
  broad: { strong: 12, weak: 28, local: 12 }
} satisfies Record<BackgroundTolerance, {
  strong: number;
  weak: number;
  local: number;
}>;
```

Implementation requirements:

1. Gather unique border coordinates once.
2. Convert border RGB values to Lab and cluster by `round(L/8),round(a/10),round(b/10)`.
3. Score clusters by sample count plus the number of distinct sides represented; select the widest dominant cluster.
4. Treat `transparentCoverage >= 0.5` as a strong seed.
5. Treat DeltaE `<= strong` as an opaque strong seed unless `outlineCoverage >= 0.25` or `saturatedCoverage >= 0.35`.
6. Treat DeltaE `<= weak` as weak background; additionally allow a cell whose DeltaE from the current background neighbor is `<= local`.
7. Flood with a queue index and four-neighbor traversal; never call `shift()`.
8. Fill only one-cell holes with at least three masked orthogonal neighbors and no outline evidence.
9. Return stable counts and a confidence in `[0, 1]` derived from dominant border support.

- [ ] **Step 4: Run background analysis tests**

Run `npm run test -- src/tests/backgroundAnalysis.test.ts`.

Expected: all tests pass, including exact full-gradient coverage and enclosure protection.

- [ ] **Step 5: Commit**

```bash
git add src/lib/image/backgroundAnalysis.ts src/types/processing.ts src/tests/backgroundAnalysis.test.ts
git commit -m "Add adaptive connected background analysis"
```

---

### Task 3: Honest Cartoon And Photo Cell Sampling

**Files:**
- Modify: `src/lib/image/cartoonSampling.ts`
- Modify: `src/lib/image/resizeImageToGrid.ts`
- Modify: `src/types/processing.ts`
- Test: `src/tests/cartoonSampling.test.ts`
- Test: `src/tests/backgroundAnalysis.test.ts`

**Interfaces:**
- Consumes: per-cell `RgbaSample[]` and the `BackgroundAnalysis.mask` from Task 2.
- Produces:

```ts
export type ProcessedImageSamples = {
  samples: GridSample[][];
  background: BackgroundAnalysis;
};

export function processImageToSamples(
  image: HTMLImageElement,
  settings: Pick<GeneratorSettings,
    | "width"
    | "height"
    | "cropMode"
    | "imageMode"
    | "backgroundMode"
    | "backgroundColor"
    | "backgroundTolerance"
  >
): ProcessedImageSamples;
```

- [ ] **Step 1: Write failing candidate-integrity tests**

Update `src/tests/cartoonSampling.test.ts`:

```ts
test("keeps enclosed neutral white as actual white", () => {
  const sample = sampleCartoonCell(repeat({ r: 255, g: 255, b: 255 }, 100));
  expect(sample.candidates[0].rgb).toEqual({ r: 255, g: 255, b: 255 });
  expect(sample.isEmpty).toBe(false);
});

test("does not rewrite a white cell to the detected colored background", () => {
  const sample = sampleCartoonCell(repeat({ r: 255, g: 255, b: 255 }, 100));
  expect(sample.candidates.some((candidate) => candidate.rgb.r < 240)).toBe(false);
});
```

Add a photo sample assertion that an averaged RGB becomes a single `kind: "color"` candidate and preserves alpha coverage as a feature rather than immediately becoming empty.

- [ ] **Step 2: Run focused tests and verify RED**

Run `npm run test -- src/tests/cartoonSampling.test.ts src/tests/backgroundAnalysis.test.ts`.

Expected: current `sampleCartoonCell` signature and detected-background substitution fail the new contract.

- [ ] **Step 3: Refactor candidate sampling**

Change `sampleCartoonCell` to:

```ts
export function sampleCartoonCell(samples: RgbaSample[]): GridSample
```

It must:

- Draw the oversampled source onto a cleared transparent canvas so source alpha and `contain` padding remain measurable.
- Accumulate transparent weight separately.
- Detect outline and Lab color clusters from actual opaque pixels only.
- Emit actual neutral white as a normal color candidate.
- Keep `backgroundCoverage` at zero until the independent mask is applied.
- Set `isEmpty` only when opaque coverage is effectively zero; later mode application may override it.

Add `samplePhotoCell(samples: RgbaSample[]): GridSample` that returns a center-weighted average of opaque pixels as a single color candidate and keeps fully transparent cells empty.

- [ ] **Step 4: Add mode application after analysis**

In `backgroundAnalysis.ts`, export:

```ts
export function applyBackgroundMode(
  samples: GridSample[][],
  analysis: BackgroundAnalysis,
  mode: BackgroundMode,
  fillColor: RgbColor
): GridSample[][];
```

Behavior:

- `preserve`: clone samples; keep source-transparent cells empty and opaque background colors unchanged.
- `empty`: set masked cells to the standard empty cell sample.
- `white-beads`: replace masked cells with one protected white candidate.
- `color`: replace masked cells with one protected `fillColor` candidate.
- Never change a non-masked cell.

Add exact mode tests proving an enclosed white cell remains `{255,255,255}` in all four modes.

- [ ] **Step 5: Run focused tests and typecheck**

```bash
npm run test -- src/tests/cartoonSampling.test.ts src/tests/backgroundAnalysis.test.ts
npm run typecheck
```

Expected: all candidate and mode tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/lib/image/cartoonSampling.ts src/lib/image/backgroundAnalysis.ts src/lib/image/resizeImageToGrid.ts src/types/processing.ts src/tests/cartoonSampling.test.ts src/tests/backgroundAnalysis.test.ts
git commit -m "Separate background masks from color sampling"
```

---

### Task 4: Unified Browser Processing Path

**Files:**
- Modify: `src/lib/image/resizeImageToGrid.ts`
- Modify: `src/app/App.tsx`
- Modify: `src/lib/beads/generatePattern.ts`
- Test: `src/tests/patternPipeline.test.ts`
- Test: `src/tests/generatePattern.test.ts`

**Interfaces:**
- Consumes: `processImageToSamples()` from Task 3.
- Produces: cartoon/photo patterns through `generatePatternFromSamples()` plus `BackgroundAnalysis` summary for React.

- [ ] **Step 1: Write failing cartoon/photo parity tests**

Add to `src/tests/patternPipeline.test.ts` a shared synthetic background mask and two sample grids:

```ts
test.each(["cartoon", "photo"] as const)(
  "%s mode honors empty background cells",
  (imageMode) => {
    const samples = modeSampleGrid(imageMode);
    const prepared = applyBackgroundMode(samples, sharedAnalysis(), "empty", WHITE_RGB);
    const pattern = generatePatternFromSamples(prepared, {
      ...settings,
      imageMode,
      backgroundMode: "empty"
    }, palette);
    expect(pattern.emptyCells).toBe(sharedAnalysis().backgroundCells);
    expect(pattern.totalBeads + pattern.emptyCells).toBe(pattern.canvasCells);
  }
);
```

- [ ] **Step 2: Run parity tests and verify RED**

Run `npm run test -- src/tests/patternPipeline.test.ts`.

Expected: photo mode still lacks a prepared sample path or the fixture helper contract.

- [ ] **Step 3: Replace App's split generation branch**

In the generation effect, replace the photo `generatePattern(resizeImageToGrid(...))` branch and cartoon branch with:

```ts
const processed = processImageToSamples(imageElement, settings);
const nextPattern = generatePatternFromSamples(
  processed.samples,
  settings,
  activePalette.colors
);

setBackgroundAnalysis(processed.background);
```

The effect dependency list must include `settings.backgroundMode`, `settings.backgroundColor`, and `settings.backgroundTolerance`, with no `removeBackground` dependency.

Keep `generatePattern(ImageData, ...)` exported and tested for compatibility, but do not call it from App.

- [ ] **Step 4: Run pipeline tests and full typecheck**

```bash
npm run test -- src/tests/patternPipeline.test.ts src/tests/generatePattern.test.ts
npm run typecheck
```

Expected: cartoon and photo parity assertions pass and no duplicate removal state remains.

- [ ] **Step 5: Commit**

```bash
git add src/lib/image/resizeImageToGrid.ts src/app/App.tsx src/lib/beads/generatePattern.ts src/tests/patternPipeline.test.ts src/tests/generatePattern.test.ts
git commit -m "Unify cartoon and photo background processing"
```

---

### Task 5: Background Control Component

**Files:**
- Create: `src/components/BackgroundSettings.tsx`
- Modify: `src/components/SettingsPanel.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.css`
- Test: `src/tests/smoke.test.ts`

**Interfaces:**
- Consumes: `settings`, `BackgroundAnalysis | null`, and the actual nearest `BeadColor` for custom fill.
- Produces: `onChange(partial: Pick<GeneratorSettings, "backgroundMode" | "backgroundColor" | "backgroundTolerance">)`.

- [ ] **Step 1: Write a failing smoke contract**

Extend `src/tests/smoke.test.ts` source-level smoke assertions to require all four visible labels and the mapped color copy:

```ts
expect(backgroundSource).toContain("保留原背景");
expect(backgroundSource).toContain("背景留空");
expect(backgroundSource).toContain("填充白豆");
expect(backgroundSource).toContain("指定豆色");
expect(backgroundSource).toContain("最终豆色");
```

- [ ] **Step 2: Run smoke test and verify RED**

Run `npm run test -- src/tests/smoke.test.ts`.

Expected: FAIL because `BackgroundSettings.tsx` does not exist.

- [ ] **Step 3: Implement `BackgroundSettings`**

Use Lucide `Image`, `CircleOff`, `Circle`, and `Palette` icons. Render four icon-and-text buttons in a `role="radiogroup"`; each button uses `role="radio"` and `aria-checked`.

Props:

```ts
type BackgroundSettingsProps = {
  mode: BackgroundMode;
  tolerance: BackgroundTolerance;
  color: string;
  analysis: BackgroundAnalysis | null;
  mappedColor: BeadColor | null;
  onChange: (partial: {
    backgroundMode?: BackgroundMode;
    backgroundTolerance?: BackgroundTolerance;
    backgroundColor?: string;
  }) => void;
};
```

Render exact summary states:

- preserve: `未修改原图背景`
- no analysis: `上传图片后显示背景识别结果`
- analyzed: `识别背景 {n} 格 · 保留主体 {n} 格`
- confidence `< 0.45`: `背景较复杂，建议使用保守识别或保留原背景`
- custom mapped: `最终豆色 {code} · {hex}` with actual swatch.

Tolerance control is a three-option segmented control visible only when mode is not `preserve`.

- [ ] **Step 4: Integrate settings and nearest palette mapping**

In App derive mapped fill with `findNearestPerceptualColor(parseHexColor(settings.backgroundColor), activePalette.colors)`, using a local `parseHexColor` helper that validates the existing `#RRGGBB` setting contract. Pass analysis and mapped color through `SettingsPanel` to `BackgroundSettings`.

Remove the old three-button `backgroundModes` block from `SettingsPanel`.

- [ ] **Step 5: Add stable responsive styles**

Add these layout contracts in `App.css`:

```css
.background-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.background-mode-button {
  min-height: 52px;
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.background-analysis-summary {
  min-height: 38px;
  display: flex;
  align-items: center;
}
```

Use existing teal selection, orange warning, 6px radius, and no card-inside-card framing.

- [ ] **Step 6: Run smoke, typecheck, and build**

```bash
npm run test -- src/tests/smoke.test.ts
npm run typecheck
npm run build
```

Expected: labels exist, TypeScript passes, production build succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/components/BackgroundSettings.tsx src/components/SettingsPanel.tsx src/app/App.tsx src/app/App.css src/tests/smoke.test.ts
git commit -m "Add explainable background controls"
```

---

### Task 6: Workbench UI Polish

**Files:**
- Modify: `src/components/SettingsPanel.tsx`
- Modify: `src/components/PatternPreview.tsx`
- Modify: `src/components/ColorStatsTable.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.css`

**Interfaces:**
- Preserves all existing component callbacks and editor behavior.
- Produces a workflow order of upload -> image mode -> background -> size -> color detail -> advanced settings.

- [ ] **Step 1: Record baseline screenshots outside the repo**

Capture 1440x1000 and 390x844 screenshots to `E:\缓存\bead-background-audit-2026-07-11\ui-before-*.png`. Record a mismatch ledger covering control hierarchy, clipping, whitespace, canvas prominence, statistics density, and mobile order.

- [ ] **Step 2: Reorder settings by workflow**

Move the existing mode section before size, render `BackgroundSettings` immediately after mode, then size and color detail. Keep crop, cleanup, and display controls inside one advanced disclosure. Do not duplicate any setting.

- [ ] **Step 3: Normalize editor chrome**

Keep all icon buttons 34x34, add a visible focus ring, keep tooltips through `title`/`aria-label`, and ensure active brush information never changes toolbar height. Use `font-variant-numeric: tabular-nums` for zoom, counts, ratios, and dimensions.

- [ ] **Step 4: Improve panel layout without decorative cards**

Use full-height panel bands with 6px border radius. At widths above 1260px retain `320px minmax(0, 1fr) 300px`; at 801-1260px use settings plus preview and place statistics as a full-width band; at 800px and below use one column in workflow order.

The first 1000px-high desktop viewport must show upload, image mode, background controls, the full preview toolbar, and the material summary without page-level horizontal scrolling.

- [ ] **Step 5: Verify UI interactions manually**

Exercise background modes, tolerance, image mode, size, color detail, tabs, zoom, paint, erase, magic, pick, mirror, undo, redo, color filter, replace, PNG, and CSV. Record any regression before continuing.

- [ ] **Step 6: Commit**

```bash
git add src/components/SettingsPanel.tsx src/components/PatternPreview.tsx src/components/ColorStatsTable.tsx src/app/App.tsx src/app/App.css
git commit -m "Polish the bead pattern workbench"
```

---

### Task 7: Regression Matrix And Documentation

**Files:**
- Modify: `README.md`
- Modify: relevant tests under `src/tests/` only when a browser finding needs a deterministic regression.

**Interfaces:**
- Consumes the complete product.
- Produces deployment evidence and updated user documentation.

- [ ] **Step 1: Run the background browser matrix**

Use transparent PNG, pure white cartoon, near-white texture, colored gradient, edge-touch subject, real JPG, Hello Kitty, and wide contain fixtures. For each relevant fixture verify preserve, empty, white, and custom modes in cartoon and photo.

Exact acceptance checks:

- Gradient background has no horizontal residual band.
- Enclosed white remains the palette white in empty/custom modes.
- Photo empty has `emptyCells > 0` and differs from preserve.
- Preserve and white differ on an opaque colored background.
- Custom mode shows the same mapped code in UI, statistics, canvas, PNG, and CSV.

- [ ] **Step 2: Run core editor and export regression**

At 58x58 verify paint +1, erase total -1, magic removes only one connected region, pick changes brush, mirror changes canvas, and undo restores each action. Download PNG and visually verify codes/board lines/no B labels. Parse CSV and assert the count column sums to `pattern.totalBeads`.

- [ ] **Step 3: Run visual QA at three viewports**

Capture after screenshots at 1440x1000, 1024x768, and 390x844 outside the repo. Inspect them with `view_image`. The mismatch ledger must have no unresolved clipping, overlap, accidental wrapping, prototype-looking spacing, mobile horizontal overflow, or obscured controls.

- [ ] **Step 4: Update README**

Document:

- four background modes
- three tolerance levels
- cartoon/photo parity
- local-only privacy
- mapped purchasing color behavior
- current limitation for complex semantic photo backgrounds
- local run, test, and build commands

- [ ] **Step 5: Run final verification**

```bash
npm run typecheck
npm run test
npm run build
```

Expected: zero TypeScript errors, all Vitest files pass, and Vite production build exits 0.

- [ ] **Step 6: Independent code review**

Review the full range from the design commit through HEAD. Fix every Critical or Important finding, add a regression test for each algorithmic finding, then rerun Step 5.

- [ ] **Step 7: Commit documentation and fixes**

```bash
git add README.md src/tests src/lib src/components src/app
git commit -m "Verify unified background workflow"
```

- [ ] **Step 8: Push the deployment-ready branch**

```bash
git push origin feature/cartoon-quality-redesign
```

Confirm the pushed SHA equals local `git rev-parse HEAD` and leave the dev server running at `http://127.0.0.1:5173/` for user inspection.

---

## Plan Self-Review

- Spec coverage: all background modes, tolerance semantics, unified cartoon/photo processing, enclosed-white protection, explainable UI, performance, error degradation, browser matrix, editor regression, export regression, and deployment gates map to Tasks 1-7.
- Placeholder scan: every code-changing step contains an exact interface, implementation rule, command, and expected result.
- Type consistency: `BackgroundMode`, `BackgroundTolerance`, `BackgroundCellFeature`, `BackgroundAnalysis`, `ProcessedImageSamples`, `analyzeBackground`, `applyBackgroundMode`, and `processImageToSamples` use the same names and ownership in every task.
- Scope check: algorithm and UI are coupled through one analysis result and one settings contract, so one plan is appropriate; backend semantic segmentation remains explicitly out of scope.
