import type { BeadPattern } from "../../types/pattern";

export type PatternHistoryState = {
  baseline: BeadPattern;
  past: BeadPattern[];
  present: BeadPattern;
  future: BeadPattern[];
  activeGroupId: number | null;
};

const HISTORY_LIMIT = 50;

export function createPatternHistory(pattern: BeadPattern): PatternHistoryState {
  return {
    baseline: pattern,
    past: [],
    present: pattern,
    future: [],
    activeGroupId: null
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
  pattern: BeadPattern,
  groupId: number | null = null
): PatternHistoryState {
  if (pattern === state.present) {
    return state;
  }

  if (groupId !== null && state.activeGroupId === groupId) {
    return {
      ...state,
      present: pattern,
      future: []
    };
  }

  return {
    ...state,
    past: [...state.past, state.present].slice(-HISTORY_LIMIT),
    present: pattern,
    future: [],
    activeGroupId: groupId
  };
}

export function finishPatternEditGroup(
  state: PatternHistoryState,
  groupId: number
): PatternHistoryState {
  if (state.activeGroupId !== groupId) {
    return state;
  }

  return { ...state, activeGroupId: null };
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
    future: [state.present, ...state.future].slice(0, HISTORY_LIMIT),
    activeGroupId: null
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
    future: state.future.slice(1),
    activeGroupId: null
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
    future: [],
    activeGroupId: null
  };
}
