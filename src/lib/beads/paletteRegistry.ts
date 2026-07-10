import { userCard221Palette, USER_CARD_PALETTE_ID } from "../../data/palettes/user-card-221";
import type { BeadPalette } from "../../types/palette";

export const DEFAULT_PALETTE_ID = USER_CARD_PALETTE_ID;

const palettes = [userCard221Palette] satisfies BeadPalette[];

const paletteById = new Map(palettes.map((palette) => [palette.id, palette]));

export function getPaletteById(paletteId: string): BeadPalette {
  const palette = paletteById.get(paletteId);

  if (!palette) {
    throw new Error(`Unknown bead palette: ${paletteId}`);
  }

  return palette;
}

export function listPalettes(): BeadPalette[] {
  return [...palettes];
}
