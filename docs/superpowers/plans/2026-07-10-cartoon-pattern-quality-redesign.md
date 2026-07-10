# Cartoon Pattern Quality Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the heuristic-heavy cartoon conversion pipeline with a deterministic, topology-preserving Lab-color pipeline and reshape the UI around fast automatic generation and practical editing.

**Architecture:** Keep Canvas image loading in the browser, but split sampling, perceptual color matching, palette selection, topology refinement, and pattern assembly into pure modules. `App` owns generated baseline state, edit history, and current pattern; UI components receive narrow callbacks. A processor boundary keeps a future OpenCV/model backend possible without changing pattern consumers.

**Tech Stack:** Vite, React 19, TypeScript, Canvas API, Vitest, CSS, lucide-react.

## Global Constraints

- Default mode is cartoon; photo is optional.
- Effect quality takes priority over preserving the current heuristic implementation.
- Use the user-provided 221-color palette only; do not invent procurement codes.
- Do not add image-specific coordinates, character-specific rules, or color-code exceptions.
- Empty background cells are not material beads.
- Keep PNG and CSV export browser-local.
- Maximum pattern size remains 300x300 and 90,000 cells.
- Run `npm run typecheck`, `npm run test`, and `npm run build` before completion.

---

### Task 1: Perceptual color science

**Files:**
- Create: `src/lib/color/lab.ts`
- Create: `src/tests/lab.test.ts`
- Modify: `src/lib/beads/colorDistance.ts`

**Interfaces:**
- Produces: `rgbToLab(rgb: RgbColor): LabColor`, `deltaE76(a: LabColor, b: LabColor): number`, `findNearestPerceptualColor(rgb: RgbColor, palette: BeadColor[], cache?: Map<string, BeadColor>): BeadColor`.

- [ ] **Step 1: Write failing Lab tests**

```ts
test("maps sRGB white and black to Lab anchors", () => {
  expect(rgbToLab({ r: 255, g: 255, b: 255 })).toEqual({ l: 100, a: 0, b: 0 });
  expect(rgbToLab({ r: 0, g: 0, b: 0 })).toEqual({ l: 0, a: 0, b: 0 });
});

test("treats perceptually close colors as closer", () => {
  const red = rgbToLab({ r: 245, g: 35, b: 55 });
  expect(deltaE76(red, rgbToLab({ r: 250, g: 40, b: 60 })))
    .toBeLessThan(deltaE76(red, rgbToLab({ r: 140, g: 60, b: 40 })));
});
```

- [ ] **Step 2: Run `cmd /c npm run test -- src/tests/lab.test.ts` and verify missing-module failure.**
- [ ] **Step 3: Implement standard D65 sRGB-to-XYZ-to-Lab conversion and cached nearest-color matching.**
- [ ] **Step 4: Run Lab and existing color-distance tests; expect all pass.**

### Task 2: Pure cartoon cell sampling

**Files:**
- Create: `src/types/processing.ts`
- Create: `src/lib/image/cartoonSampling.ts`
- Create: `src/tests/cartoonSampling.test.ts`
- Modify: `src/lib/image/resizeImageToGrid.ts`
- Remove after migration: `src/lib/image/cartoonPreprocess.ts`

**Interfaces:**
- Produces: `GridSample`, `GridColorCandidate`, `sampleCartoonCell(samples, options): GridSample`, and `resizeImageToSamples(...): GridSample[][]`.
- `GridSample` contains `candidates`, `confidence`, `edgeCoverage`, and `backgroundCoverage`.

- [ ] **Step 1: Write failing sampling tests**

```ts
test("prefers a covered black line over gray antialiasing", () => {
  const sample = sampleCartoonCell([...black(24), ...gray(12), ...white(64)], defaults);
  expect(sample.candidates[0].kind).toBe("outline");
  expect(sample.candidates[0].rgb).toEqual({ r: 0, g: 0, b: 0 });
});

test("protects a small saturated yellow detail from brown edge pixels", () => {
  const sample = sampleCartoonCell([...yellow(16), ...brown(6), ...black(8), ...white(70)], defaults);
  expect(sample.candidates[0].kind).toBe("color");
  expect(sample.candidates[0].rgb.r).toBeGreaterThan(220);
});
```

- [ ] **Step 2: Run the test and verify it fails because the new module is absent.**
- [ ] **Step 3: Implement coverage histograms using Lab bins, explicit outline/background anchors, center weighting, and confidence.**
- [ ] **Step 4: Integrate Canvas high-resolution sampling without collapsing each cell to averaged `ImageData`.**
- [ ] **Step 5: Run sampling tests and existing crop tests; expect all pass.**

### Task 3: Palette selection and topology-preserving pattern generation

**Files:**
- Create: `src/lib/beads/selectPatternPalette.ts`
- Create: `src/lib/beads/refinePatternTopology.ts`
- Rewrite: `src/lib/beads/generatePattern.ts`
- Modify: `src/tests/generatePattern.test.ts`

**Interfaces:**
- Consumes: `GridSample[][]`, user palette, `GeneratorSettings`.
- Produces: `selectPatternPalette(samples, maxColors, palette): BeadColor[]`, `refinePatternTopology(labels, samples, options): PatternCell[][]`, `generatePatternFromSamples(samples, settings, palette): BeadPattern`.

- [ ] **Step 1: Replace heuristic-specific tests with failing behavior tests**

```ts
test("preserves two separate symmetric dark eye components", () => {
  const result = generatePatternFromSamples(symmetricEyes, cartoonSettings, palette);
  expect(result.cells[eyeY][leftEyeX].colorId).toBe("black");
  expect(result.cells[eyeY][rightEyeX].colorId).toBe("black");
  expect(mirrorCodes(result.cells)).toEqual(codeRows(result.cells));
});

test("does not introduce brown or olive into a yellow detail", () => {
  const result = generatePatternFromSamples(yellowNoseFixture, cartoonSettings, palette);
  expect(usedCodes(result)).toEqual(expect.arrayContaining(["yellow"]));
  expect(usedCodes(result)).not.toEqual(expect.arrayContaining(["brown", "olive"]));
});
```

- [ ] **Step 2: Run focused tests and verify failures against the old shape-compaction behavior.**
- [ ] **Step 3: Implement weighted palette selection with protected black, white, and saturated anchors; do not fill the requested maximum.**
- [ ] **Step 4: Map each sample to the nearest selected Lab color while retaining confidence.**
- [ ] **Step 5: Implement one low-confidence neighborhood pass; only replace a cell when one neighbor color has at least three orthogonal/diagonal votes and improves candidate score.**
- [ ] **Step 6: Remove warm-color replacement, dark-shape compaction, and unconditional sparse-color rewriting.**
- [ ] **Step 7: Run all bead-generation tests; expect symmetric components and protected details to pass.**

### Task 4: Explicit background emptiness and material totals

**Files:**
- Modify: `src/types/settings.ts`
- Modify: `src/types/pattern.ts`
- Modify: `src/lib/beads/countColors.ts`
- Modify: `src/lib/export/exportCsv.ts`
- Modify: `src/lib/export/renderPatternCanvas.ts`
- Modify: `src/tests/countColors.test.ts`
- Modify: `src/tests/generatePattern.test.ts`

**Interfaces:**
- Produces: `BackgroundMode = "white-beads" | "empty" | "color"`, `BeadPattern.canvasCells`, `BeadPattern.emptyCells`, and `BeadPattern.totalBeads` as non-empty material count.

- [ ] **Step 1: Write failing tests asserting empty cells are excluded from counts and CSV rows.**
- [ ] **Step 2: Run focused tests and verify current totals incorrectly include empty cells.**
- [ ] **Step 3: Propagate background classification into `PatternCell.isEmpty`; render checkerboard/blank for empty cells.**
- [ ] **Step 4: Recompute material totals from non-empty cells while leaving board dimensions unchanged.**
- [ ] **Step 5: Run count, export, and generation tests; expect totals to match non-empty cells.**

### Task 5: Generated baseline and edit history

**Files:**
- Create: `src/lib/history/patternHistory.ts`
- Create: `src/tests/patternHistory.test.ts`
- Modify: `src/app/App.tsx`
- Modify: `src/components/PatternPreview.tsx`

**Interfaces:**
- Produces: `PatternHistoryState`, `createPatternHistory(pattern)`, `applyPatternEdit`, `undoPatternEdit`, `redoPatternEdit`, `resetPatternEdits`.

- [ ] **Step 1: Write failing reducer tests for apply, undo, redo, reset, and redo invalidation.**
- [ ] **Step 2: Run tests and verify missing-module failure.**
- [ ] **Step 3: Implement capped immutable history with a 50-state limit.**
- [ ] **Step 4: Make parameter regeneration create a new baseline; route paint, erase, magic wand, replace, and mirror through history.**
- [ ] **Step 5: Run history and edit-pattern tests; expect all pass.**

### Task 6: Settings and automatic processing UI

**Files:**
- Rewrite: `src/components/SettingsPanel.tsx`
- Modify: `src/types/settings.ts`
- Modify: `src/lib/validation/validateSettings.ts`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.css`

**Interfaces:**
- Settings expose `imageMode: "cartoon" | "photo"`, `colorDetail: "simple" | "standard" | "rich"`, `backgroundMode`, dimensions, and advanced cleanup options.

- [ ] **Step 1: Add component/state tests where practical for default cartoon settings and detail-to-max-color mapping.**
- [ ] **Step 2: Verify tests fail against current `samplingMode` and 16/32/64 public controls.**
- [ ] **Step 3: Replace public algorithm controls with 卡通/照片 and 简洁/标准/丰富 controls; default to 卡通 + 标准.**
- [ ] **Step 4: Move crop and cleanup controls into native `<details>` advanced settings.**
- [ ] **Step 5: Remove the Generate button and stale copy; show inline automatic-processing state.**
- [ ] **Step 6: Run typecheck and tests; expect pass.**

### Task 7: Workbench layout and material list

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Rewrite: `src/components/PatternPreview.tsx`
- Rewrite: `src/components/ColorStatsTable.tsx`
- Modify: `src/components/ExportPanel.tsx`
- Rewrite: `src/app/App.css`

**Interfaces:**
- Uses lucide icons for edit commands and tooltips through `title`/accessible labels.
- Color replacement opens per-row controls without widening the table.

- [ ] **Step 1: Install `lucide-react` and use only named icon imports.**
- [ ] **Step 2: Build compact header and 300px/flexible/320px desktop tracks with sticky independent side panels.**
- [ ] **Step 3: Add source/effect/grid views, undo/redo/reset buttons, processing status, and stable canvas sizing.**
- [ ] **Step 4: Replace the four-column table with scan-friendly color rows; place replacement selection in an expanding row/popup region.**
- [ ] **Step 5: Add mobile single-column layout at 800px and prevent page/table horizontal overflow at 390px.**
- [ ] **Step 6: Run typecheck, tests, and build; expect pass.**

### Task 8: End-to-end visual and behavioral acceptance

**Files:**
- Modify as findings require: `src/app/App.css`, relevant components, sampling/generation modules.
- Update: `README.md`

**Interfaces:**
- Manual input: `E:\缓存\codex-clipboard-BqNMLS.png`.

- [ ] **Step 1: Start Vite at `http://127.0.0.1:5173/`.**
- [ ] **Step 2: Upload the Hello Kitty fixture and generate 29x29; verify symmetric eyes, yellow-only nose detail, one principal black, coherent red and blue regions.**
- [ ] **Step 3: Repeat at 58x58 and verify material totals, board count, single-color filtering, replacement, paint, erase, undo, redo, reset, mirror, PNG, and CSV.**
- [ ] **Step 4: Capture desktop 1440px and mobile 390px evidence; verify no overlap or horizontal page/table scroll.**
- [ ] **Step 5: Check console errors and framework overlays; fix any findings and repeat the failing interaction.**
- [ ] **Step 6: Update README with cartoon-first behavior, background semantics, automatic generation, test/build commands, privacy, and optional future backend boundary.**
- [ ] **Step 7: Run fresh final commands:**

```text
cmd /c npm run typecheck
cmd /c npm run test
cmd /c npm run build
```

Expected: all commands exit 0, all test files pass, Vite production bundle builds.
