import { describe, expect, test } from "vitest";
import { userCard221Palette } from "../data/palettes/user-card-221";
import { DEFAULT_PALETTE_ID, getPaletteById, listPalettes } from "../lib/beads/paletteRegistry";
import { hexToRgb } from "../lib/beads/palette";

describe("user-card-221 palette", () => {
  test("contains the user-provided 221 colors", () => {
    expect(userCard221Palette.id).toBe("user-card-221");
    expect(userCard221Palette.brand).toBe("custom");
    expect(userCard221Palette.colors).toHaveLength(221);
  });

  test("is the only registered palette", () => {
    expect(DEFAULT_PALETTE_ID).toBe("user-card-221");
    expect(getPaletteById("user-card-221")).toBe(userCard221Palette);
    expect(listPalettes().map((palette) => palette.id)).toEqual(["user-card-221"]);
  });

  test("has unique ids and codes", () => {
    const ids = userCard221Palette.colors.map((color) => color.id);
    const codes = userCard221Palette.colors.map((color) => color.code);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(codes).size).toBe(codes.length);
  });

  test("uses valid hex colors", () => {
    expect(userCard221Palette.colors.every((color) => /^#[0-9A-F]{6}$/i.test(color.hex))).toBe(
      true
    );
  });

  test("keeps rgb values consistent with hex", () => {
    for (const color of userCard221Palette.colors) {
      expect(color.rgb).toEqual(hexToRgb(color.hex));
    }
  });

  test("keeps code and hex order from the provided card", () => {
    expect(userCard221Palette.colors[0]).toMatchObject({ code: "A1", hex: "#FAF4C8" });
    expect(userCard221Palette.colors[25]).toMatchObject({ code: "A26", hex: "#FFC830" });
    expect(userCard221Palette.colors[26]).toMatchObject({ code: "B1", hex: "#E6EE31" });
    expect(userCard221Palette.colors[58]).toMatchObject({ code: "C1", hex: "#E8FFE7" });
    expect(userCard221Palette.colors[220]).toMatchObject({ code: "M15", hex: "#757D78" });
  });
});
