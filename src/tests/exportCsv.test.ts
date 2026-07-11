import { afterEach, describe, expect, test, vi } from "vitest";
import { downloadMaterialsCsv } from "../lib/export/exportCsv";
import type { BeadPattern } from "../types/pattern";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("downloadMaterialsCsv", () => {
  test("always revokes its object URL when the download click throws", () => {
    const click = vi.fn(() => {
      throw new Error("download blocked");
    });
    const link = { href: "", download: "", click };
    vi.stubGlobal("document", { createElement: vi.fn(() => link) });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:materials");
    const revokeObjectUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    expect(() => downloadMaterialsCsv(pattern())).toThrow("download blocked");
    expect(revokeObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:materials");
  });
});

function pattern(): BeadPattern {
  return {
    width: 1,
    height: 1,
    cells: [],
    palette: [],
    colorCounts: {},
    canvasCells: 1,
    emptyCells: 1,
    totalBeads: 0,
    board: { width: 1, height: 1, columns: 1, rows: 1, total: 1 }
  };
}
