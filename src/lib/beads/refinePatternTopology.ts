import { deltaE76, rgbToLab } from "../color/lab";
import type { BeadColor } from "../../types/bead";
import type { PatternCell } from "../../types/pattern";
import type { GridSample } from "../../types/processing";

export function refinePatternTopology(
  cells: PatternCell[][],
  samples: GridSample[][],
  palette: BeadColor[]
): PatternCell[][] {
  const paletteById = new Map(palette.map((color) => [color.id, color]));

  return cells.map((row, y) =>
    row.map((cell, x) => {
      const sample = samples[y]?.[x];

      if (
        !sample ||
        cell.isEmpty ||
        sample.confidence >= 0.58 ||
        sample.candidates[0]?.protected
      ) {
        return cell;
      }

      const neighborCounts = countNeighborColors(cells, x, y);
      const dominant = [...neighborCounts.entries()].sort((a, b) => b[1] - a[1])[0];

      if (!dominant || dominant[1] < 5 || dominant[0] === cell.colorId) {
        return cell;
      }

      const currentColor = paletteById.get(cell.colorId);
      const dominantColor = paletteById.get(dominant[0]);
      const sourceRgb = sample.candidates[0]?.rgb;

      if (!currentColor || !dominantColor || !sourceRgb) {
        return cell;
      }

      const sourceLab = rgbToLab(sourceRgb);
      const currentDistance = deltaE76(sourceLab, rgbToLab(currentColor.rgb));
      const dominantDistance = deltaE76(sourceLab, rgbToLab(dominantColor.rgb));

      if (dominantDistance > currentDistance + 6) {
        return cell;
      }

      return {
        ...cell,
        colorId: dominantColor.id,
        code: dominantColor.code,
        hex: dominantColor.hex
      };
    })
  );
}

function countNeighborColors(cells: PatternCell[][], x: number, y: number): Map<string, number> {
  const counts = new Map<string, number>();

  for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
      if (offsetX === 0 && offsetY === 0) {
        continue;
      }

      const neighbor = cells[y + offsetY]?.[x + offsetX];

      if (!neighbor || neighbor.isEmpty) {
        continue;
      }

      counts.set(neighbor.colorId, (counts.get(neighbor.colorId) ?? 0) + 1);
    }
  }

  return counts;
}
