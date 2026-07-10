import type { BeadPattern } from "../../types/pattern";

export type PatternHistoryState = {
  baseline: BeadPattern;
  past: BeadPattern[];
  present: BeadPattern;
  future: BeadPattern[];
};

const HISTORY_LIMIT = 50;

export function createPatternHistory(pattern: BeadPattern): PatternHistoryState {
  return {
    baseline: pattern,
    past: [],
    present: pattern,
    future: []
  };
}

export function replacePatternBaseline(
  _state: PatternHistoryState | null,
  pattern: BeadPattern
): PatternHistoryState {
  return createPatternHistory(pattern);
}

export function applyPatternEdit(
  state: PatternHistoryState,
  pattern: BeadPattern
): PatternHistoryState {
  if (pattern === state.present) {
    return state;
  }

  return {
    ...state,
    past: [...state.past, state.present].slice(-HISTORY_LIMIT),
    present: pattern,
    future: []
  };
}

export function undoPatternEdit(state: PatternHistoryState): PatternHistoryState {
  const previous = state.past.at(-1);

  if (!previous) {
    return state;
  }

  return {
    ...state,
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future].slice(0, HISTORY_LIMIT)
  };
}

export function redoPatternEdit(state: PatternHistoryState): PatternHistoryState {
  const next = state.future[0];

  if (!next) {
    return state;
  }

  return {
    ...state,
    past: [...state.past, state.present].slice(-HISTORY_LIMIT),
    present: next,
    future: state.future.slice(1)
  };
}

export function resetPatternEdits(state: PatternHistoryState): PatternHistoryState {
  if (state.present === state.baseline && state.past.length === 0 && state.future.length === 0) {
    return state;
  }

  return {
    ...state,
    past: [],
    present: state.baseline,
    future: []
  };
}
