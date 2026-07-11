# Final Fix 4 Report

## Base and scope

- Worktree: `E:\python\拼豆\.worktrees\unified-background-workbench`
- Required clean base: `499e1b44e9dff559e1463db0ea420eb867522e67`
- `git rev-parse HEAD` returned the required SHA before edits.
- `git status --short` returned no entries before edits.
- The existing `MAX_PATTERN_WIDTH = 300` and `MAX_PATTERN_HEIGHT = 300` validation was not changed.
- Background analysis, upload/loading, generator cleanup, palette data, and pattern generation were not changed.

## TDD evidence

### Baseline

Command:

```text
npm.cmd test -- --run
```

Result before test or production edits: exit 0, 24 test files passed, 194 tests passed.

PowerShell's `npm` shim was blocked by the machine execution policy, so all recorded Node commands use the equivalent `npm.cmd` executable.

### RED

Tests were added before production edits, then this focused command was run:

```text
npm.cmd test -- src/tests/canvasSizing.test.ts src/tests/gridLineInterpolation.test.ts src/tests/renderPatternCanvas.test.ts src/tests/exportPng.test.ts src/tests/patternRenderPresets.test.ts src/tests/PatternCanvas.test.tsx src/tests/PatternPreview.test.tsx src/tests/ExportPanel.test.tsx
```

Result: exit 1. Eight focused files failed; 13 tests failed and 6 passed, with two expected missing-helper suite failures. The observed failures proved:

- `canvasSizing` and `interpolateGridLine` did not exist.
- A 300x300 render accepted cell size 22 and allocated over budget.
- Allocation errors were not normalized and cell size 11 suppressed color codes.
- The 300x300 PNG preset remained at cell size 22.
- PNG null-blob and synchronous render errors escaped instead of rejecting a Promise.
- `ExportPanel` neither locked duplicate PNG clicks nor rendered an alert.
- Drag painting sampled only endpoints, pointer cancel was absent, and leave ended the stroke.
- The tab index helper, roving focus, keyboard handler, stable IDs, and tabpanel relationship were absent.

No production file had been edited when this RED result was recorded.

Final self-review identified asymmetric interpolation tie-breaking. The reverse expectation was tightened before changing the helper, then `npm.cmd test -- src/tests/gridLineInterpolation.test.ts` exited 1 with exactly the reverse-stroke test failing (1 failed, 6 passed). Canonical endpoint ordering was added, and `npm.cmd test -- src/tests/gridLineInterpolation.test.ts src/tests/PatternCanvas.test.tsx` then exited 0 with 12 tests passed.

### GREEN and refactor

Final focused command (same command as RED): exit 0, 8 test files passed, 32 tests passed.

An intermediate typecheck exposed an incorrect test-double signature in `exportPng.test.ts`; the fake `toBlob` implementation was corrected without changing production behavior. The next typecheck passed.

## Changed files

Production:

- `src/lib/export/canvasSizing.ts`: shared deterministic cell-size fitter and budget guard.
- `src/lib/editor/interpolateGridLine.ts`: pure deterministic integer-grid interpolation.
- `src/lib/export/renderPatternCanvas.ts`: pre-allocation validation, recoverable allocation/context errors, and readable codes at fitted size 11.
- `src/lib/export/patternRenderPresets.ts`: PNG cell size 22 fitted through shared limits.
- `src/lib/export/exportPng.ts`: Promise-based blob creation, rejection handling, and URL cleanup.
- `src/components/PatternCanvas.tsx`: bounded intrinsic canvas, preserved CSS scale, continuous paint/erase strokes, and pointer lifecycle reset.
- `src/components/PatternPreview.tsx`: enabled-tab selection helper, roving focus, keyboard activation, IDs, and tabpanel ARIA contract.
- `src/components/ExportPanel.tsx`: awaited PNG export, duplicate lock, disabled state, and local accessible errors.
- `src/app/App.css`: local export error styling.

Tests and evidence:

- `src/tests/canvasSizing.test.ts`
- `src/tests/gridLineInterpolation.test.ts`
- `src/tests/renderPatternCanvas.test.ts`
- `src/tests/exportPng.test.ts`
- `src/tests/patternRenderPresets.test.ts`
- `src/tests/PatternCanvas.test.tsx`
- `src/tests/PatternPreview.test.tsx`
- `src/tests/ExportPanel.test.tsx`
- `.superpowers/sdd/final-fix-4-report.md`

## Exact verification commands and results

```text
npm.cmd test -- src/tests/canvasSizing.test.ts src/tests/gridLineInterpolation.test.ts src/tests/renderPatternCanvas.test.ts src/tests/exportPng.test.ts src/tests/patternRenderPresets.test.ts src/tests/PatternCanvas.test.tsx src/tests/PatternPreview.test.tsx src/tests/ExportPanel.test.tsx
```

Exit 0: 8 test files passed, 32 tests passed.

```text
npm.cmd test -- --run
```

Exit 0: 31 test files passed, 223 tests passed.

```text
npm.cmd run typecheck
```

Exit 0: both `tsconfig.app.json` and `tsconfig.node.json` completed with no diagnostics.

```text
npm.cmd run build
```

Exit 0: TypeScript build and Vite production build passed; 1,821 modules transformed.

```text
git diff --check
```

Exit 0: no whitespace errors. Git emitted only the repository's existing LF-to-CRLF checkout warnings.

## Canvas performance and memory calculations

- Limits are 4096 pixels per dimension and 12,000,000 backing pixels total.
- 58x58 at preferred cell size 22 remains `58 * 22 = 1276` in each dimension. Area is `1276 * 1276 = 1,628,176` pixels. Raw RGBA storage is `1,628,176 * 4 = 6,512,704` bytes, about 6.21 MiB.
- For 300x300, the dimension bound is `floor(4096 / 300) = 13`. The area bound is `floor(sqrt(12,000,000 / (300 * 300))) = 11`. The deterministic fitter therefore selects 11.
- 300x300 at cell size 11 is 3300x3300, or 10,890,000 pixels. Raw RGBA storage is 43,560,000 bytes, about 41.54 MiB, below the 48,000,000-byte (45.78 MiB) raw RGBA area budget.
- A 300x300 grid preview with preferred display cell size 24 keeps its 7200x7200 CSS size at 100% zoom while its intrinsic canvas remains 3300x3300. Existing overflow scrolling and `image-rendering: pixelated` remain intact.
- The fitter is O(1). Line interpolation is O(max(abs(dx), abs(dy))) with at most 300 cells per accepted-pattern segment. Rendering remains O(pattern width * pattern height) and allocates no second full-size canvas.

## Self-review

- The shared fitter returns the largest positive integer at or below the preferred size satisfying both budgets and throws a recoverable safety message if cell size 1 cannot fit.
- Direct render options are validated before either canvas dimension is assigned. Assignment and context failures are normalized; export converts them to Promise rejections.
- PNG blob failure rejects from the callback rather than throwing asynchronously. Successful downloads revoke their object URL in `finally`.
- 58x58 PNG dimensions, grid, codes, board lines, and suppressed board labels remain covered. A fitted 300x300 render draws color codes at cell size 11.
- Paint and erase interpolate each segment with direction-symmetric tie-breaking while skipping the already-edited previous endpoint. Pointer up/cancel reset state; leave is intentionally non-destructive under pointer capture. Magic wand and picker remain single-cell actions.
- Tab tests cover disabled-source skipping, wraparound, Home/End, active-only tab stops, keyboard focus movement, stable relationships, and source/overview panel labeling.
- The diff is restricted to the ownership area named in the brief. No dependency file or unrelated commit was changed, and no push was performed.
