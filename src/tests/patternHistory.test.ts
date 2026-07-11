import { describe, expect, test } from "vitest";
import {
  applyPatternEdit,
  createPatternHistory,
  finishPatternEditGroup,
  redoPatternEdit,
  replacePatternBaseline,
  resetPatternEdits,
  undoPatternEdit
} from "../lib/history/patternHistory";
import type { BeadPattern } from "../types/pattern";

describe("pattern history", () => {
  test("applies, undoes, and redoes an edit", () => {
    const baseline = pattern("baseline");
    const edited = pattern("edited");
    const applied = applyPatternEdit(createPatternHistory(baseline), edited);
    const undone = undoPatternEdit(applied);
    const redone = redoPatternEdit(undone);

    expect(applied.present).toBe(edited);
    expect(undone.present).toBe(baseline);
    expect(redone.present).toBe(edited);
  });

  test("clears redo history after a new edit", () => {
    const baseline = pattern("baseline");
    const first = pattern("first");
    const second = pattern("second");
    const state = undoPatternEdit(applyPatternEdit(createPatternHistory(baseline), first));
    const next = applyPatternEdit(state, second);

    expect(next.future).toEqual([]);
    expect(redoPatternEdit(next)).toBe(next);
  });

  test("resets edits to the generated baseline", () => {
    const baseline = pattern("baseline");
    const state = applyPatternEdit(createPatternHistory(baseline), pattern("edited"));
    const reset = resetPatternEdits(state);

    expect(reset.present).toBe(baseline);
    expect(reset.past).toEqual([]);
    expect(reset.future).toEqual([]);
  });

  test("replaces the baseline when settings regenerate the pattern", () => {
    const previous = applyPatternEdit(
      createPatternHistory(pattern("old-baseline")),
      pattern("old-edit")
    );
    const nextBaseline = pattern("new-baseline");
    const next = replacePatternBaseline(previous, nextBaseline);

    expect(next.baseline).toBe(nextBaseline);
    expect(next.present).toBe(nextBaseline);
    expect(next.past).toEqual([]);
    expect(next.future).toEqual([]);
  });

  test("groups live segment updates from one stroke into one undo entry", () => {
    const baseline = pattern("baseline");
    const firstSegment = pattern("first-segment");
    const secondSegment = pattern("second-segment");
    const first = applyPatternEdit(createPatternHistory(baseline), firstSegment, 17);
    const second = applyPatternEdit(first, secondSegment, 17);
    const finished = finishPatternEditGroup(second, 17);

    expect(first.present).toBe(firstSegment);
    expect(second.present).toBe(secondSegment);
    expect(second.past).toEqual([baseline]);
    expect(undoPatternEdit(finished).present).toBe(baseline);
  });
});

function pattern(id: string): BeadPattern {
  return {
    width: 1,
    height: 1,
    cells: [[{ x: 0, y: 0, colorId: id, code: id, hex: "#000000" }]],
    palette: [],
    colorCounts: { [id]: 1 },
    canvasCells: 1,
    emptyCells: 0,
    totalBeads: 1,
    board: { width: 29, height: 29, columns: 1, rows: 1, total: 1 }
  };
}
