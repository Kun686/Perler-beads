import { describe, expect, test } from "vitest";
import { splitBoards } from "../lib/beads/splitBoards";

describe("splitBoards", () => {
  test("29 x 29 uses one board", () => {
    expect(splitBoards(29, 29, 29, 29)).toEqual({
      width: 29,
      height: 29,
      columns: 1,
      rows: 1,
      total: 1
    });
  });

  test("58 x 58 uses four boards", () => {
    expect(splitBoards(58, 58, 29, 29).total).toBe(4);
  });

  test("30 x 29 uses two boards", () => {
    expect(splitBoards(30, 29, 29, 29)).toMatchObject({
      columns: 2,
      rows: 1,
      total: 2
    });
  });

  test("87 x 58 uses six boards", () => {
    expect(splitBoards(87, 58, 29, 29)).toMatchObject({
      columns: 3,
      rows: 2,
      total: 6
    });
  });
});
