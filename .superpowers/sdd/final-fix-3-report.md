# Final Fix 3 Report

## Root causes

- `App` cleared background analysis and generation status for invalid settings or
  generation failures, but retained `patternHistory` and the selected color. The
  stale pattern therefore remained editable and exportable.
- `ImageUploader` had no request identity. Any pending load could invoke callbacks
  and clear loading state after a newer selection, and unmount did not invalidate
  pending work.
- `loadImageFromFile` created an object URL and assigned `Image.src` before checking
  decoded dimensions. Oversized images therefore reached browser decode, and
  malformed headers had no deterministic pre-decode failure.
- `GeneratorSettings` still carried three fields that the active application
  pipeline did not consume. Defaults, validation, UI updates, and typed fixtures
  kept that dead state alive.

## RED evidence

- `npm.cmd run test -- src/tests/loadImage.test.ts`: 13 of 13 tests failed.
  `readImageDimensions` did not exist, oversized cases reached decode and timed
  out, and malformed headers had no deterministic parser error.
- `npm.cmd run test -- src/tests/ImageUploader.test.ts`: 5 of 5 tests failed
  because `createUploadRequestController` did not exist. The tests cover stale
  success, stale failure, invalid-newer selection, current loading state, and
  unmount cleanup with deferred promises.
- `npm.cmd run test -- src/tests/appStateSafety.test.ts src/tests/generatorPresets.test.ts src/tests/validateSettings.test.ts`:
  5 tests failed. The generated-output reset and its invalid/error call sites were
  absent, retired defaults remained present, and retired merge-threshold validation
  still rejected settings.
- Strict Mode self-review added one more RED cycle:
  `npm.cmd run test -- src/tests/ImageUploader.test.ts` failed 1 of 6 tests because
  the controller had no cleanup/reactivation API. This exposed that the initial
  implementation would remain disposed after React's development effect replay.

## Changed files

- `src/app/App.tsx`
- `src/components/ImageUploader.tsx`
- `src/components/SettingsPanel.tsx`
- `src/lib/image/loadImage.ts`
- `src/lib/settings/generatorPresets.ts`
- `src/lib/validation/validateSettings.ts`
- `src/types/settings.ts`
- `src/tests/ImageUploader.test.ts`
- `src/tests/appStateSafety.test.ts`
- `src/tests/loadImage.test.ts`
- `src/tests/generatePattern.test.ts`
- `src/tests/generatorPresets.test.ts`
- `src/tests/patternPipeline.test.ts`
- `src/tests/validateSettings.test.ts`
- `.superpowers/sdd/final-fix-3-report.md`

## Commands and results

- `npm.cmd run test -- src/tests/appStateSafety.test.ts src/tests/generatorPresets.test.ts src/tests/validateSettings.test.ts src/tests/ImageUploader.test.ts src/tests/loadImage.test.ts`:
  PASS, 5 files and 30 tests.
- `npm.cmd run test`: PASS, 23 files and 179 tests.
- `npm.cmd run typecheck`: PASS.
- `npm.cmd run build`: PASS, 1,819 modules transformed.
- `git diff --check`: PASS.

`npm.cmd` was used because the PowerShell execution policy blocks `npm.ps1`.

## Self-review

- Invalid uploaded-image settings synchronously clear history/pattern, background
  analysis, selected color, and generating state. The effect guard repeats the
  reset defensively, and returning to valid settings still schedules automatic
  generation through the existing effect.
- Generation exceptions clear the previous generated output before presenting the
  error, so editing and exports cannot target stale settings.
- Every uploader selection increments the request generation before validation.
  Only the current request changes callbacks/loading; stale successes revoke their
  object URLs. Effect cleanup invalidates pending work, and effect setup supports
  Strict Mode replay without reviving invalidated requests.
- PNG, JPEG, VP8X, VP8, and VP8L reads are bounds-checked before each structured
  access. Pixel count is checked before object-URL creation and again after decode.
- `dithering`, `colorMergeThreshold`, and application-level `samplingMode` are gone.
  The standalone `SamplingMode` type and `ResizeImageToGridOptions.samplingMode`
  remain for legacy helper compatibility.
- No background analysis, canvas/export sizing, interpolation, tab, dependency, or
  package-lock behavior was changed.

## Concerns

None.

## Review Fix Evidence

### Root cause follow-up

The first parser pass extracted dimensions after checking only local offsets. It
did not prove that those offsets belonged to a complete, internally consistent
PNG IHDR, JPEG SOF, or WebP RIFF/chunk header. The first test pass also exercised
App state via source strings and uploader lifecycle via controller methods, so
removing real React wiring could leave those tests green.

### RED evidence

`npm.cmd run test -- src/tests/loadImage.test.ts` failed 9 of 27 tests after the
review fixtures were added. Every malformed PNG, JPEG, and WebP case reached the
sentinel `Image` constructor and failed with `browser decode was touched` instead
of `Image header is malformed or unsupported.` The failing cases were:

- PNG zero IHDR length and truncation before the complete 33-byte IHDR chunk;
- JPEG SOF missing its component field, inconsistent component records, and a
  missing `0xff` marker prefix;
- WebP RIFF size past EOF, missing odd-chunk padding, VP8 inter-frame header, and
  VP8L nonzero version.

The five new 4,000 x 4,000 `loadImageFromFile` cases passed during RED, proving
that the existing strict `>` pixel guard permits exactly 16,000,000 pixels for
PNG, JPEG, VP8X, VP8, and VP8L.

Mounted-test mutation checks supplied integration RED evidence against the
otherwise-correct reviewed implementation:

- With the App generation-error reset temporarily removed,
  `npm.cmd run test -- src/tests/appStateSafety.test.ts` failed 1 of 3 tests:
  `a generation error clears the previous pattern` received the old pattern
  instead of `null`.
- With ImageUploader's real `useEffect` lifecycle wiring temporarily removed,
  `npm.cmd run test -- src/tests/ImageUploaderComponent.test.tsx` failed 1 of 2
  tests: unmount produced zero `URL.revokeObjectURL("blob:pending")` calls.

Both mutations were restored immediately after the expected failures. The
mounted suites then passed 5 of 5 tests.

### Review changes

- PNG now requires the signature, declared IHDR length 13, `IHDR` type, and the
  complete 13-byte data plus four-byte CRC field before dimensions are returned.
- JPEG now requires marker prefixes, rejects a repeated SOI/zero marker, and
  requires SOF length to equal `8 + 3 * componentCount` with at least one complete
  component record.
- WebP now requires the RIFF boundary to match the file, checks padded first-chunk
  bounds, requires VP8X's fixed ten-byte chunk, rejects VP8 inter frames, and
  requires VP8L version zero.
- App tests mount the real App and execute upload, invalid settings, generation
  error, and invalid-to-valid regeneration through React state and effects.
- ImageUploader tests mount the real component under `StrictMode`, drive its file
  input, replay effects, unmount with deferred work, and verify stale URL cleanup.

`react-test-renderer` 19.2.7 and its React 19 typings were added as dev-only test
infrastructure. The repository's Vitest environment is `node` and has no DOM
renderer, so an effect-capable test renderer was necessary for genuine component
mount/unmount coverage. Its version matches React 19.2.7, it is absent from runtime
dependencies, and no browser bundle dependency was added.

### Final verification

- `npm.cmd run test -- src/tests/loadImage.test.ts src/tests/appStateSafety.test.ts src/tests/ImageUploaderComponent.test.tsx src/tests/ImageUploader.test.ts`:
  PASS, 4 files and 38 tests.
- `npm.cmd run test`: PASS, 24 files and 194 tests.
- `npm.cmd run typecheck`: PASS.
- `npm.cmd run build`: PASS, 1,819 modules transformed.
- `git diff --check`: PASS.

### Review self-check

All reviewer-named malformed cases call `loadImageFromFile` and assert both
`URL.createObjectURL` and `Image` remain untouched. RIFF payload bounds account for
the mandatory even-byte padding independently of the declared file boundary.
The standalone post-decode oversized guard remains covered. No App or uploader
production behavior changed in this review fix; the new mounted tests protect the
existing state and lifecycle wiring. No canvas, background, palette, export,
interpolation, or tab module was touched.
