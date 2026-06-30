import type { BeadColor, RgbColor } from "../../types/bead";
import type { BeadPattern, PatternCell } from "../../types/pattern";
import type { GeneratorSettings } from "../../types/settings";
import { findNearestColor } from "./colorDistance";
import { countColors } from "./countColors";
import { BASE_BEAD_PALETTE } from "./palette";
import { splitBoards } from "./splitBoards";

type PaletteHit = {
  color: BeadColor;
  count: number;
  order: number;
};

type PatternGenerationSettings = Omit<GeneratorSettings, "maxColors"> & {
  maxColors: number;
};

export function generatePattern(
  imageData: ImageData,
  settings: PatternGenerationSettings,
  basePalette: BeadColor[] = BASE_BEAD_PALETTE
): BeadPattern {
  if (imageData.width !== settings.width || imageData.height !== settings.height) {
    throw new Error("ImageData dimensions must match generator settings.");
  }

  const selectedPalette = selectPaletteFromImageData(imageData, settings.maxColors, basePalette);
  const nearestCache = new Map<string, BeadColor>();
  const cells: PatternCell[][] = [];

  for (let y = 0; y < settings.height; y += 1) {
    const row: PatternCell[] = [];

    for (let x = 0; x < settings.width; x += 1) {
      const color = findNearestColor(readPixel(imageData, x, y), selectedPalette, nearestCache);

      row.push({
        x,
        y,
        colorId: color.id,
        hex: color.hex,
        code: color.code
      });
    }

    cells.push(row);
  }

  return {
    width: settings.width,
    height: settings.height,
    cells,
    palette: selectedPalette,
    colorCounts: countColors(cells),
    totalBeads: settings.width * settings.height,
    board: splitBoards(settings.width, settings.height, settings.boardWidth, settings.boardHeight)
  };
}

export function selectPaletteFromImageData(
  imageData: ImageData,
  maxColors: number,
  basePalette: BeadColor[]
): BeadColor[] {
  const nearestCache = new Map<string, BeadColor>();
  const hits = new Map<string, PaletteHit>();
  const orderLookup = new Map(basePalette.map((color, index) => [color.id, index]));

  for (let y = 0; y < imageData.height; y += 1) {
    for (let x = 0; x < imageData.width; x += 1) {
      const color = findNearestColor(readPixel(imageData, x, y), basePalette, nearestCache);
      const existing = hits.get(color.id);

      if (existing) {
        existing.count += 1;
      } else {
        hits.set(color.id, {
          color,
          count: 1,
          order: orderLookup.get(color.id) ?? Number.MAX_SAFE_INTEGER
        });
      }
    }
  }

  const selected = [...hits.values()]
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .slice(0, maxColors)
    .map((hit) => hit.color);

  return selected.length > 0 ? selected : basePalette.slice(0, maxColors);
}

function readPixel(imageData: ImageData, x: number, y: number): RgbColor {
  const index = (y * imageData.width + x) * 4;

  return {
    r: imageData.data[index] ?? 0,
    g: imageData.data[index + 1] ?? 0,
    b: imageData.data[index + 2] ?? 0
  };
}
