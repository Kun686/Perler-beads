import { describe, expect, test } from "vitest";
import { resolveCartoonOutlineCandidates } from "../lib/image/resolveCartoonOutlines";
import type { GridColorCandidate, GridSample } from "../types/processing";

const outline = (coverage: number): GridColorCandidate => ({
  kind: "outline",
  rgb: { r: 0, g: 0, b: 0 },
  coverage,
  score: coverage * 2,
  protected: coverage >= 0.34
});

const background = (coverage: number): GridColorCandidate => ({
  kind: "background",
  rgb: { r: 255, g: 255, b: 255 },
  coverage,
  score: coverage * 0.5,
  protected: coverage >= 0.9
});

function sample(edgeCoverage: number): GridSample {
  const candidates = [outline(edgeCoverage), background(1 - edgeCoverage)].sort(
    (a, b) => b.score - a.score
  );

  return {
    candidates,
    confidence: 0.4,
    edgeCoverage,
    backgroundCoverage: 1 - edgeCoverage,
    isEmpty: false
  };
}

describe("resolveCartoonOutlineCandidates", () => {
  test("keeps a strong outline as the leading candidate", () => {
    const resolved = resolveCartoonOutlineCandidates([[sample(0.42)]]);

    expect(resolved[0][0].candidates[0].kind).toBe("outline");
    expect(resolved[0][0].candidates[0].protected).toBe(true);
  });

  test("demotes an unsupported weak outline", () => {
    const resolved = resolveCartoonOutlineCandidates([[sample(0.2)]]);

    expect(resolved[0][0].candidates[0].kind).toBe("background");
    expect(resolved[0][0].candidates[1].kind).toBe("outline");
  });

  test("keeps a weak outline that bridges two strong outline cells", () => {
    const resolved = resolveCartoonOutlineCandidates([
      [sample(0.42), sample(0.2), sample(0.42)]
    ]);

    expect(resolved[0][1].candidates[0].kind).toBe("outline");
  });

  test("does not grow a weak outline from ordinary adjacent support", () => {
    const resolved = resolveCartoonOutlineCandidates([
      [sample(0.42), sample(0.42)],
      [sample(0.2), sample(0)]
    ]);

    expect(resolved[1][0].candidates[0].kind).toBe("background");
  });

  test("reduces the score of a demoted outline below the preferred fill", () => {
    const resolved = resolveCartoonOutlineCandidates([[sample(0.2)]]);
    const background = resolved[0][0].candidates.find((candidate) => candidate.kind === "background");
    const outline = resolved[0][0].candidates.find((candidate) => candidate.kind === "outline");

    expect(background).toBeDefined();
    expect(outline).toBeDefined();
    expect(outline!.score).toBeLessThan(background!.score);
  });

  test("does not change empty background samples", () => {
    const empty = { ...sample(0), isEmpty: true };
    const resolved = resolveCartoonOutlineCandidates([[empty]]);

    expect(resolved[0][0]).toEqual(empty);
  });
});
