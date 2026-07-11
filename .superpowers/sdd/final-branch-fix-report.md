# Final whole-branch fix report

## Base and scope

- Worktree: `E:\python\拼豆\.worktrees\unified-background-workbench`
- Required clean base: `c1dacd6cdad4429e444f3591ca1a020a013756ed`
- Before edits, `git rev-parse HEAD` returned the required SHA and `git status --short` returned no entries.
- `.superpowers/sdd/final-branch-review.md` was read before project inspection or edits.
- Scope covers all five Important findings and all four Minor findings from that review.
- No runtime dependency was added. Existing background, palette, upload concurrency, generation invariants, editor history, and export contracts were preserved.

## Root causes and fixes

### 1. Pointer release endpoint and live drag work

The canvas delivered interpolated paint/erase segments only from `pointermove`; owned `pointerup` cleared the pointer and closed history without sampling its coordinate. Each delivered segment also updated React state immediately, and every resulting pattern rendered by resetting both backing dimensions and repainting every cell and color code.

`PatternCanvas` now:

- interpolates the owned paint/erase `pointerup` coordinate before group completion;
- queues move segments and emits at most one live batch per animation frame;
- synchronously flushes all queued cells, including the release-only endpoint, before `onStrokeEnd`;
- flushes already-delivered move work on cancel, lost capture, and teardown;
- retains initiating pointer/tool/group ownership and one history group.

`renderPatternToCanvas` now assigns each backing dimension only when it changes. `renderPatternChangesToCanvas` uses immutable row identity to skip untouched rows, compares cells only in changed rows, redraws changed fills/codes, and restores only adjacent grid and board-line segments. Geometry, render-option, board-label, incompatible-row, canvas-size, or color-code-signature changes fall back to a full render.

### 2. Flood queue complexity

Magic erase dequeued with `Array.shift()` and marked cells only after dequeue, so a uniform 300x300 region performed 360,001 shifts because duplicate and out-of-bounds neighbors were queued. Photo surrounded-island cleanup performed 90,000 shifts for the same-size uniform component.

Both traversals now use monotonically increasing queue indices and enqueue-time visitation. Magic erase uses flat cell indices plus a `Uint8Array`; photo cleanup uses one shared `Uint8Array` across components. A production-source audit found no remaining `.shift()` call under `src/lib`, `src/components`, or `src/app`; existing background/cartoon queue code already used index cursors.

### 3. Fixed image-header legality

The pre-decode gate previously extracted dimensions after only narrow signature/length checks. Valid test PNGs also carried illegal zero-valued IHDR fields and no valid CRC.

The gate now validates:

- PNG: legal bit-depth/color-type pairs, compression method 0, filter method 0, interlace 0/1, and the IHDR CRC over type plus data;
- JPEG: marker-specific SOF precision, progressive component-count limit, exact component records, unique component IDs, horizontal/vertical sampling factors 1..4, table selectors 0..3, and lossless table selector 0;
- WebP: exact RIFF extent and zero odd-byte padding, VP8X reserved flag/payload bits and canvas product, VP8 key-frame/version/show-frame/start-code/partition bounds, plus the existing VP8L signature/version and chunk-bound checks.

Fixtures now contain structurally legal fixed headers. One-field mutation tests call `loadImageFromFile`; PNG semantic-field mutations recompute CRC so rejection cannot be attributed to a stale checksum. Every malformed case proves both `URL.createObjectURL` and `Image` remain untouched.

### 4. Crop radio semantics

The crop choices were independent unnamed native radios. They now share `name="crop-mode"` and are contained by a `role="radiogroup"` labelled by `crop-title`. Static rendered evidence proves three native radios, one checked member, one shared name, and no custom `tabIndex`, leaving arrow-key selection to native browser radio behavior.

### 5. CSV ownership and recoverable UI errors

CSV URL revocation occurred only after a successful click and CSV exceptions escaped the component. The downloader now owns its object URL with `try/finally`. `ExportPanel` catches CSV failures in the same local `role="alert"` surface as PNG, keeps the action enabled, clears the error on retry, and recovers on the next successful click.

### 6. Cleanup copy

Both modes claimed zero meant automatic, while photo cleanup treats non-positive thresholds as disabled. Both cleanup controls now say `0 为自动（自适应）` in cartoon mode and `0 为关闭` in photo mode.

### 7. Node and exact-lock evidence

`package.json` and the lockfile root now contain the exact engine value `^20.19.0 || >=22.12.0`; README states the same prerequisite. A clean `npm ci` removed the extraneous `playwright-core` and installed locked Vitest 3.2.6 before the final gates.

## TDD evidence

### Baseline

```text
npm.cmd test -- --run
```

Before test or production edits: exit 0, 31 test files passed, 237 tests passed (installed Vitest 3.2.7 drift noted by the review).

### RED

All regression tests were added before production edits. The first run exposed a recursive Vitest spy interaction in the queue benchmark; only the test harness was changed to a scoped direct `Array.prototype.shift` counter. Production files were still untouched. The clean RED command was:

```text
npm.cmd test -- src/tests/PatternCanvas.test.tsx src/tests/PatternCanvasPerformance.test.tsx src/tests/renderPatternCanvas.test.ts src/tests/editPattern.test.ts src/tests/generatePattern.test.ts src/tests/loadImage.test.ts src/tests/SettingsPanel.test.tsx src/tests/exportCsv.test.ts src/tests/ExportPanel.test.tsx src/tests/smoke.test.ts
```

Exit 1: 10 test files failed; 29 tests failed and 62 passed. Expected failures proved:

- release-only paint and erase endpoints stopped at cell 2 instead of cell 4;
- 100 move events produced 101 cell callbacks instead of one initial plus one frame batch;
- the integrated 300x300 codes-on drag left release cell 299 unchanged;
- repeated full renders assigned width/height twice;
- magic erase performed 360,001 shifts and photo cleanup performed 90,000 shifts;
- 17 PNG/JPEG/WebP field mutations reached the decode path (`browser decode was touched`);
- crop radiogroup/shared-name evidence and photo-off copy were absent;
- a thrown CSV click revoked no URL and escaped `ExportPanel`;
- package, lock root, and README had no exact Node engine evidence.

### Focused GREEN

Same command as RED: exit 0, 10 test files passed, 91 tests passed.

Additional slice checks:

```text
npm.cmd test -- src/tests/PatternCanvas.test.tsx src/tests/PatternCanvasPerformance.test.tsx src/tests/renderPatternCanvas.test.ts src/tests/editPattern.test.ts src/tests/generatePattern.test.ts
```

Exit 0: 5 files passed, 33 tests passed.

```text
npm.cmd test -- src/tests/loadImage.test.ts
```

Exit 0: 1 file passed, 46 tests passed.

```text
npm.cmd test -- src/tests/SettingsPanel.test.tsx src/tests/exportCsv.test.ts src/tests/ExportPanel.test.tsx src/tests/smoke.test.ts
```

Exit 0: 4 files passed, 12 tests passed.

## Complexity and performance evidence

- A move segment contains at most 300 interpolated cells. Move events append O(segment length) work and schedule one frame callback; `pointerup` performs one synchronous final flush.
- The 300x300 codes-on integration paints cells 0..299 across a long drag, observes live state before release, includes the release-only endpoint, keeps exactly one undo entry, and restores the original pattern with one undo.
- Across that integration, the 3300x3300 backing store receives exactly one width assignment, one height assignment, and one full `clearRect`. Post-initial color-code draws are bounded to at most the 300 changed cells, rather than 90,000 codes per segment.
- The existing 300x300 backing size remains 10,890,000 pixels (`3300 * 3300`), or 43,560,000 raw RGBA bytes (about 41.54 MiB). Dirty rendering allocates no second canvas.
- Dirty edit rendering is O(changed rows * pattern width + changed cells/guides). A wholesale same-size pattern replacement can require O(width * height) comparison or full fallback, but ordinary batch paint/erase preserves untouched row identity.
- Each flood queue now enqueues a matching cell at most once. Traversal is O(width * height) time and O(width * height) worst-case memory; the visitation bitmap is 90,000 bytes at 300x300, excluding the numeric queue/component output.
- PNG fixed-header work is constant over 17 CRC bytes; JPEG validation is O(component count); WebP fixed-header validation is constant. Compressed image payloads remain delegated to browser decode.

## Exact-lock verification

The first `npm.cmd ci` attempt exited 1 with `EPERM` because an existing Vite/esbuild process for this exact worktree held `node_modules/@esbuild/win32-x64/esbuild.exe`. Only that worktree-owned server process tree was stopped. The retry was:

```text
npm.cmd ci
```

Exit 0: 107 packages added, 108 audited, 0 vulnerabilities.

```text
npm.cmd ls --depth=0
```

Exit 0: clean direct tree, locked Vitest 3.2.6, no extraneous package.

```text
npm.cmd audit --json
```

Exit 0: 0 info/low/moderate/high/critical vulnerabilities.

```text
npm.cmd test -- --run
```

Exit 0 on the exact lock tree: 34 test files passed, 268 tests passed.

```text
npm.cmd run typecheck
```

Exit 0: both `tsconfig.app.json` and `tsconfig.node.json` completed without diagnostics.

```text
npm.cmd run build
```

Exit 0: TypeScript and Vite production build passed; 1,821 modules transformed.

```text
rg -n "\.shift\(" src/lib src/components src/app
```

No matches (`NO_PRODUCTION_SHIFT_CALLS`).

```text
git diff --check
```

Exit 0: no whitespace errors; Git emitted only the repository's existing LF-to-CRLF checkout warnings.

## Review and residual limitations

- In-app browser bootstrap failed before navigation with `codex/sandbox-state-meta: missing field sandboxPolicy`. No external browser controller was substituted. Crop grouping therefore uses the allowed strongest available rendered evidence in `SettingsPanel.test.tsx`; native arrow-key behavior was not manually replayed in this environment.
- `codex review --uncommitted` remained active without emitting output and was terminated after the additional review window. A manual diff audit checked pointer/group ordering, dirty-render full fallbacks, queue visitation, fixed-header field ranges, URL ownership, and package/lock scope; no additional Critical or Important issue was found.
- Header validation intentionally stops at fixed structural fields. It is not a PNG/JPEG/WebP decoder; compressed payload integrity remains the browser decoder's responsibility, followed by the retained post-decode pixel guard.
- Live drag commits are frame-rate bounded rather than event-rate bounded. Release/cancel/lost-capture/teardown flush pending committed input synchronously so the final state and undo boundary do not depend on a later frame.
- The local Vite server was restarted after the exact-lock install at `http://127.0.0.1:5174/`.

No push was performed.
