import type { BeadColor, RgbColor } from "../../types/bead";

const paletteRows: Array<[string, string, string]> = [
  ["A01", "White", "#FFFFFF"],
  ["A02", "Cream", "#F3E7C8"],
  ["A03", "Tan", "#C9A36A"],
  ["A04", "Brown", "#7A4A28"],
  ["A05", "Dark Brown", "#3B2415"],
  ["A06", "Black", "#111111"],
  ["A07", "Light Gray", "#C9CDD2"],
  ["A08", "Gray", "#7F8792"],
  ["A09", "Dark Gray", "#454B54"],
  ["A10", "Pastel Pink", "#F7B7C8"],
  ["A11", "Pink", "#EF6F9A"],
  ["A12", "Hot Pink", "#E22C7A"],
  ["A13", "Red", "#D92323"],
  ["A14", "Dark Red", "#8F1D21"],
  ["A15", "Coral", "#F06C55"],
  ["A16", "Orange", "#F27A24"],
  ["A17", "Light Orange", "#F9A94A"],
  ["A18", "Yellow", "#F7D83E"],
  ["A19", "Pastel Yellow", "#F8E989"],
  ["A20", "Olive", "#8A8D32"],
  ["A21", "Lime", "#A7D43B"],
  ["A22", "Green", "#3EAA49"],
  ["A23", "Dark Green", "#1F6B3D"],
  ["A24", "Mint", "#9BE0C5"],
  ["A25", "Teal", "#249B9B"],
  ["A26", "Dark Teal", "#14606A"],
  ["A27", "Pastel Blue", "#A8D8F0"],
  ["A28", "Sky Blue", "#5DADE2"],
  ["A29", "Blue", "#2D68C4"],
  ["A30", "Dark Blue", "#1E3E82"],
  ["A31", "Navy", "#18294F"],
  ["A32", "Lavender", "#B9A4E6"],
  ["A33", "Purple", "#7E55B7"],
  ["A34", "Dark Purple", "#4D2B78"],
  ["A35", "Magenta", "#B7358A"],
  ["A36", "Maroon", "#6E263F"],
  ["A37", "Peach", "#F3B18F"],
  ["A38", "Salmon", "#E98278"],
  ["A39", "Sand", "#D8C08B"],
  ["A40", "Gold", "#C9962C"],
  ["A41", "Mustard", "#B9821F"],
  ["A42", "Rust", "#A34C24"],
  ["A43", "Light Brown", "#A87545"],
  ["A44", "Chocolate", "#5C3824"],
  ["A45", "Ice Blue", "#D2EEF7"],
  ["A46", "Aqua", "#43C7C6"],
  ["A47", "Turquoise", "#168EAF"],
  ["A48", "Cobalt", "#24549A"],
  ["A49", "Periwinkle", "#7E94D4"],
  ["A50", "Lilac", "#D0B5E8"],
  ["A51", "Rose", "#D95B8A"],
  ["A52", "Wine", "#8B2F5C"],
  ["A53", "Pale Green", "#CDE88E"],
  ["A54", "Leaf Green", "#6DBE45"],
  ["A55", "Forest", "#275B33"],
  ["A56", "Ivory", "#FFF2D2"],
  ["A57", "Beige", "#E2CFA6"],
  ["A58", "Copper", "#B76330"],
  ["A59", "Brick", "#9F3532"],
  ["A60", "Blush", "#F5A6A6"],
  ["A61", "Light Violet", "#C8C0F0"],
  ["A62", "Slate", "#637083"],
  ["A63", "Charcoal", "#2D333B"],
  ["A64", "Pure Black", "#000000"]
];

export const BASE_BEAD_PALETTE: BeadColor[] = paletteRows.map(([code, name, hex]) => ({
  id: code,
  code,
  name,
  hex,
  rgb: hexToRgb(hex)
}));

export function hexToRgb(hex: string): RgbColor {
  const normalized = hex.replace("#", "").trim();

  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
}
