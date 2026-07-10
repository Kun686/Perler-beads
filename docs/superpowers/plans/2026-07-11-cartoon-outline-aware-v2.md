# Cartoon Outline-Aware V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce over-thick cartoon outlines while preserving connected thin lines, meaningful small accents, background topology, deterministic output, and the existing editing/export workflow.

**Architecture:** Add a grid-level outline resolver between cell sampling and palette selection, then add a sample-aware adaptive cleanup stage after initial labeling. Keep the user 221-color palette, Lab matching, Canvas renderer, and pure frontend runtime unchanged.

**Tech Stack:** React, TypeScript, Canvas API, Vitest, Playwright browser QA.

## Global Constraints

- All image processing remains in the browser; no backend or image upload.
- Do not add OpenCV, WASM, or another large image dependency.
- Output is deterministic and uses only the existing user 221-color palette.
- Maximum supported grid remains 150x150.
- PNG export keeps color codes and board lines but no B1/B2 board labels.
- Effect preview hides board lines; production grid preview keeps them.

---

### Task 1: Resolve Strong And Weak Outline Candidates

**Files:**
- Create: `src/lib/image/resolveCartoonOutlines.ts`
- Create: `src/tests/resolveCartoonOutlines.test.ts`

**Interfaces:**
- Consumes: `GridSample[][]` from `resizeImageToSamples`.
- Produces: `resolveCartoonOutlineCandidates(samples: GridSample[][]): GridSample[][]`.

- [ ] **Step 1: Write failing tests for strong, unsupported weak, and bridging weak outlines**

```ts
expect(resolveCartoonOutlineCandidates([[strongOutline]])[0][0].candidates[0].kind)
  .toBe("outline");
expect(resolveCartoonOutlineCandidates([[weakOutlineWithBackground]])[0][0].candidates[0].kind)
  .toBe("background");
expect(resolveCartoonOutlineCandidates([[strong, weak, strong]])[0][1].candidates[0].kind)
  .toBe("outline");
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd run test -- src/tests/resolveCartoonOutlines.test.ts`

Expected: FAIL because `resolveCartoonOutlineCandidates` does not exist.

- [ ] **Step 3: Implement deterministic hysteresis**

Use a strong coverage threshold, a weak coverage threshold, eight-neighbor support, and opposite-neighbor bridge checks. Unsupported weak outlines must move behind the best non-outline candidate without deleting evidence from the sample.

```ts
export function resolveCartoonOutlineCandidates(samples: GridSample[][]): GridSample[][] {
  return samples.map((row, y) => row.map((sample, x) =>
    resolveSample(sample, countStrongNeighbors(samples, x, y), bridgesStrongOutline(samples, x, y))
  ));
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm.cmd run test -- src/tests/resolveCartoonOutlines.test.ts`

Expected: all outline resolver tests pass.

- [ ] **Step 5: Commit the resolver**

```bash
git add src/lib/image/resolveCartoonOutlines.ts src/tests/resolveCartoonOutlines.test.ts
git commit -m "Add outline hysteresis for cartoon grids"
```

### Task 2: Add Sample-Aware Adaptive Cleanup

**Files:**
- Create: `src/lib/beads/adaptiveCartoonCleanup.ts`
- Create: `src/tests/adaptiveCartoonCleanup.test.ts`

**Interfaces:**
- Consumes: mapped `PatternCell[][]`, resolved `GridSample[][]`, selected `BeadColor[]`, and optional explicit thresholds.
- Produces: `cleanupCartoonPattern(cells, samples, palette, options): PatternCell[][]`.

- [ ] **Step 1: Write failing tests for protected accents and low-confidence islands**

```ts
expect(cleanupCartoonPattern(cellsWithProtectedYellowNose, protectedSamples, palette, options)[1][1].colorId)
  .toBe("yellow");
expect(cleanupCartoonPattern(cellsWithGraySpeck, lowConfidenceSamples, palette, options)[1][1].colorId)
  .toBe("white");
```

Also verify that explicit threshold `0` enables adaptive cartoon defaults, while photo mode remains unchanged.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd run test -- src/tests/adaptiveCartoonCleanup.test.ts`

Expected: FAIL because the cleanup module does not exist.

- [ ] **Step 3: Implement protected rare-color and component cleanup**

Compute adaptive limits from grid size, preserve any component backed by a protected or high-confidence source candidate, and merge only low-confidence components whose boundary has a clear dominant color.

```ts
export type CartoonCleanupOptions = {
  smallColorMergeCount: number;
  isolatedCleanupCount: number;
};

export function cleanupCartoonPattern(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[],
  options: CartoonCleanupOptions
): PatternCell[][];
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm.cmd run test -- src/tests/adaptiveCartoonCleanup.test.ts`

Expected: protected accents remain and low-confidence islands merge.

- [ ] **Step 5: Commit adaptive cleanup**

```bash
git add src/lib/beads/adaptiveCartoonCleanup.ts src/tests/adaptiveCartoonCleanup.test.ts
git commit -m "Add adaptive cartoon topology cleanup"
```

### Task 3: Integrate V2 Into Pattern Generation

**Files:**
- Modify: `src/lib/beads/generatePattern.ts`
- Modify: `src/tests/patternPipeline.test.ts`

**Interfaces:**
- Calls `resolveCartoonOutlineCandidates` before palette selection for cartoon mode only.
- Calls `cleanupCartoonPattern` after initial mapping and low-confidence neighbor refinement.

- [ ] **Step 1: Add pipeline tests for outline trimming, protected accents, determinism, and color-count consistency**

```ts
const first = generatePatternFromSamples(samples, settings, palette);
const second = generatePatternFromSamples(samples, settings, palette);
expect(second).toEqual(first);
expect(Object.values(first.colorCounts).reduce((sum, count) => sum + count, 0))
  .toBe(first.totalBeads);
```

- [ ] **Step 2: Run pipeline tests and verify RED**

Run: `npm.cmd run test -- src/tests/patternPipeline.test.ts`

Expected: the unsupported weak outline remains black before integration.

- [ ] **Step 3: Replace the old explicit-only cleanup path**

For photo mode, retain the existing mapping behavior. For cartoon mode, pass resolved samples through palette selection, labeling, spatial refinement, and adaptive cleanup.

- [ ] **Step 4: Run all algorithm tests**

Run: `npm.cmd run test -- src/tests/cartoonSampling.test.ts src/tests/patternPipeline.test.ts src/tests/generatePattern.test.ts src/tests/adaptiveCartoonCleanup.test.ts src/tests/resolveCartoonOutlines.test.ts`

Expected: all focused algorithm tests pass.

- [ ] **Step 5: Commit pipeline integration**

```bash
git add src/lib/beads/generatePattern.ts src/tests/patternPipeline.test.ts
git commit -m "Integrate outline-aware cartoon pipeline"
```

### Task 4: Separate Effect Preview From Production Board Guides

**Files:**
- Modify: `src/lib/export/patternRenderPresets.ts`
- Modify: `src/tests/patternRenderPresets.test.ts`

**Interfaces:**
- `createPreviewRenderOptions` returns `showBoardLines: false` for `mode: "overview"`.
- Grid preview and PNG export retain board lines and disable board labels.

- [ ] **Step 1: Update the render preset test to require guide-free effect preview**

- [ ] **Step 2: Run the test and verify RED**

Run: `npm.cmd run test -- src/tests/patternRenderPresets.test.ts`

- [ ] **Step 3: Implement the mode-dependent board-line setting**

```ts
showBoardLines: mode === "grid"
```

- [ ] **Step 4: Run the render preset test and verify GREEN**

- [ ] **Step 5: Commit the preview behavior**

```bash
git add src/lib/export/patternRenderPresets.ts src/tests/patternRenderPresets.test.ts
git commit -m "Separate effect and production grid guides"
```

### Task 5: Real-Image Tuning And Completion Verification

**Files:**
- Modify only the V2 threshold constants if real-image evidence requires it.
- Test: existing Vitest suite plus browser QA artifacts outside the repository.

**Interfaces:**
- No new public API.

- [ ] **Step 1: Generate the public Hello Kitty sample at 29x29, 58x58, and 116x116**

Record used colors, black count, rare colors, generation duration, and screenshots. The 58x58 target is 5-6 colors, yellow nose retained, no unnecessary 1-2 bead colors, and black ratio 19%-21%.

- [ ] **Step 2: Verify background and editing regressions**

Test white beads, empty connected background, custom background, paint, erase, magic erase, color replacement, mirror, undo, and redo.

- [ ] **Step 3: Verify exports**

Download PNG and CSV. Confirm PNG has cell codes and board lines without B1/B2 labels. Confirm CSV counts sum to total beads.

- [ ] **Step 4: Run required commands**

```bash
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

Expected: all commands exit 0.

- [ ] **Step 5: Run desktop and mobile browser QA**

Use `1920x1200` and `390x844`; verify no horizontal overflow, no framework overlay, no relevant console errors, and visible interaction state changes.

- [ ] **Step 6: Commit final tuning and verification changes**

```bash
git add src docs
git commit -m "Complete cartoon outline-aware generation v2"
```

