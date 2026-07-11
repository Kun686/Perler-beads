# Final Fix 2 Report

## Root cause

Background selection treated each quantized Lab bin as a complete border model.
A smooth three-side background could therefore be split across bins while a
uniform, neutral subject on one edge became the selected model. Low-confidence
requests also continued to use the selected UI tolerance instead of the
conservative flood thresholds. Ragged feature matrices reached Lab conversion
without a deterministic validation error.

## RED evidence

`npm.cmd run test -- src/tests/backgroundAnalysis.test.ts` initially failed 3 of 33
tests:

- non-rectangular grids raised a property-access error rather than the required
  rectangular-grid error;
- the 20x20 smooth three-side fixture selected the one-edge neutral subject and
  masked all 400 cells in balanced mode (`detectedColor.r` was 122);
- low-confidence `balanced` and `broad` masks differed from `conservative`.

After adding the exact low-confidence UI-copy assertions, the focused UI run also
failed because the rendered source still used the previous guidance text.

## Implementation summary

- Validated rectangular feature grids before Lab analysis while preserving empty
  grids.
- Replaced dominant-bin selection with deterministic Lab components that retain
  same-bin support and join locally continuous neighboring bins. Border coordinates
  remain unique, components use index-based queue traversal, side breadth is ranked
  before sample count, and selected-component support constrains border growth.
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
- `.superpowers/sdd/final-fix-2-report.md`

## Verification commands and results

- `npm.cmd run test -- src/tests/backgroundAnalysis.test.ts`: RED as described above.
- `npm.cmd run test -- src/tests/backgroundAnalysis.test.ts src/tests/backgroundSettings.test.tsx src/tests/smoke.test.ts`: PASS, 43 tests.
- `npm.cmd run test`: PASS, 153 tests.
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

## Remaining concern

This remains a deterministic color-and-connectivity heuristic, not semantic
segmentation. A subject that is locally indistinguishable from the selected border
component can still require preserving the original background or manual cleanup;
the low-confidence fallback limits damage but cannot infer scene meaning.

## Review Fix Evidence

Review finding: component construction globally enqueued every matching Lab-bin
border coordinate, allowing disconnected regions to share side breadth and
confidence.

RED: after adding `keeps disconnected border regions in the same Lab bin separate`,
`npm.cmd test -- src/tests/backgroundAnalysis.test.ts` failed exactly as expected:
the disconnected fixture returned confidence `0.4` instead of the spatial
component confidence `0.25`.

Fix: removed global Lab-bin expansion. Border component membership now reaches a
sample only through an orthogonally adjacent border path whose Lab distance is at
most the local link threshold. The existing side-breadth fixture now uses two
genuinely connected competing components. The warning source, rendered test, and
source test retain the required no-final-period string.

Focused verification command and output:

```text
npm.cmd test -- src/tests/backgroundAnalysis.test.ts src/tests/backgroundSettings.test.tsx src/tests/smoke.test.ts
Test Files  3 passed (3)
Tests       44 passed (44)
```
