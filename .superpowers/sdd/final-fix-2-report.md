# Final Fix 2 Report

## Root cause

Background selection treated all matching quantized Lab bins as one global border
cluster. A smooth three-side background could therefore be split across bins while
a uniform, neutral subject on one edge became the selected model. Low-confidence
requests also continued to use the selected UI tolerance instead of the
conservative flood thresholds. Ragged feature matrices reached Lab conversion
without a deterministic validation error.

## RED evidence

`npm.cmd test -- src/tests/backgroundAnalysis.test.ts` initially failed 3 of 33
tests:

- non-rectangular grids raised a property-access error rather than the required
  rectangular-grid error;
- the 20x20 smooth three-side fixture selected the one-edge neutral subject
  (`detectedColor.r` was 120);
- low-confidence `balanced` and `broad` masks differed from `conservative`.

After adding the exact low-confidence UI-copy assertions, the focused UI run also
failed because the rendered source still used the previous guidance text.

## Implementation summary

- Validated rectangular feature grids before Lab analysis while preserving empty
  grids.
- Replaced dominant-bin selection with deterministic, locally connected border
  components. Border coordinates remain unique, components use index-based queue
  traversal, side breadth is ranked before sample count, and selected-component
  support constrains border growth.
- Calculated confidence before flood fill and selected conservative flood
  thresholds below 0.45 without modifying the returned confidence.
- Added regression coverage for the three-side background, connected-component
  side breadth, low-confidence fallback, matrix validation, confidence stability,
  and protected evidence. Updated the low-confidence UI copy and README.

## Changed files

- `src/lib/image/backgroundAnalysis.ts`
- `src/tests/backgroundAnalysis.test.ts`
- `src/components/BackgroundSettings.tsx`
- `src/tests/backgroundSettings.test.tsx`
- `src/tests/smoke.test.ts`
- `README.md`

## Verification commands and results

- `npm.cmd test -- src/tests/backgroundAnalysis.test.ts`: RED as described above.
- `npm.cmd test -- src/tests/backgroundAnalysis.test.ts src/tests/backgroundSettings.test.tsx src/tests/smoke.test.ts`: PASS, 43 tests.
- `npm.cmd test`: PASS, 153 tests.
- `npm.cmd run typecheck`: PASS.
- `npm.cmd run build`: PASS.
- `git diff --check`: PASS.

`npm.cmd` was used because PowerShell execution policy blocks `npm.ps1`.

## Self-review

The selected border component is computed before flood fill, so confidence cannot
be inflated by a large flood result. The main regression preserves the subject
edge, keeps the detected background from covering all 400 cells, and exercises
the smooth local-link path. Existing transparent, gradient, exact-threshold,
protected-outline/saturation, one-cell-hole, and four-mode tests remain covered.
