import type { BeadPaletteColor } from "./palette";

export type { RgbColor } from "./palette";

type LegacyBeadColorFields = "id" | "code" | "name" | "hex" | "rgb";

export type BeadColor = Pick<BeadPaletteColor, LegacyBeadColorFields> &
  Partial<Omit<BeadPaletteColor, LegacyBeadColorFields>>;
