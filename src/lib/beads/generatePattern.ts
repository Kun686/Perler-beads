import { findNearestPerceptualColor } from "../color/lab";
import type { BeadColor, RgbColor } from "../../types/bead";
import type { BeadPattern, PatternCell } from "../../types/pattern";
import type { GridSample } from "../../types/processing";
import type { GeneratorSettings } from "../../types/settings";
import { isCanonicalFilledBackgroundSample } from "../image/backgroundAnalysis";
import { resolveCartoonOutlineCandidates } from "../image/resolveCartoonOutlines";
import { cleanupCartoonPattern } from "./adaptiveCartoonCleanup";
import { countColors } from "./countColors";
import { refinePatternTopology } from "./refinePatternTopology";
import { repairExteriorOutlineFragments } from "./repairExteriorOutlineFragments";
import { selectPatternPalette } from "./selectPatternPalette";
import { splitBoards } from "./splitBoards";

type PatternGenerationSettings = Omit<GeneratorSettings, "maxColors"> & {
  maxColors: number;
};

export function generatePatternFromSamples(
  samples: GridSample[][],
  settings: PatternGenerationSettings,
  basePalette: BeadColor[]
): BeadPattern {
  validateSampleDimensions(samples, settings.width, settings.height);

  const preparedSamples =
    settings.imageMode === "cartoon"
      ? resolveCartoonOutlineCandidates(samples)
      : samples;
  const selectedPalette = selectPatternPalette(
    preparedSamples,
    settings.maxColors,
    basePalette,
    settings.imageMode
  );
  const initialCells = labelSamples(preparedSamples, selectedPalette);
  const refinedCells = refinePatternTopology(initialCells, preparedSamples, selectedPalette);
  const cleanedCells =
    settings.imageMode === "cartoon"
      ? cleanupCartoonPattern(refinedCells, preparedSamples, selectedPalette, settings)
      : applyExplicitCleanup(refinedCells, settings, selectedPalette);
  const outlineRepairedCells =
    settings.imageMode === "cartoon"
      ? repairExteriorOutlineFragments(cleanedCells, preparedSamples, selectedPalette)
      : cleanedCells;
  const finalCells = restoreExactBackgroundCells(
    outlineRepairedCells,
    preparedSamples,
    selectedPalette,
    basePalette
  );
  const colorCounts = countColors(finalCells);
  const usedColorIds = new Set(Object.keys(colorCounts));
  const usedPalette = buildUsedPatternPalette(selectedPalette, usedColorIds);
  const canvasCells = settings.width * settings.height;
  const totalBeads = Object.values(colorCounts).reduce((sum, count) => sum + count, 0);

  return {
    width: settings.width,
    height: settings.height,
    cells: finalCells,
    palette: usedPalette,
    colorCounts,
    canvasCells,
    emptyCells: canvasCells - totalBeads,
    totalBeads,
    board: splitBoards(settings.width, settings.height, settings.boardWidth, settings.boardHeight)
  };
}

function restoreExactBackgroundCells(
  cells: PatternCell[][],
  samples: GridSample[][],
  selectedPalette: BeadColor[],
  basePalette: BeadColor[]
): PatternCell[][] {
  const nearestCache = new Map<string, BeadColor>();
  const selectedById = new Map(selectedPalette.map((color) => [color.id, color]));

  return cells.map((row, y) =>
    row.map((cell, x) => {
      if (cell.isEmpty) {
        return cell;
      }

      const sample = samples[y]?.[x];

      if (!sample || !isCanonicalFilledBackgroundSample(sample)) {
        return cell;
      }

      const mandatoryColor = findNearestPerceptualColor(
        sample.candidates[0].rgb,
        basePalette,
        nearestCache
      );
      const exactColor = selectedById.get(mandatoryColor.id);

      if (!exactColor) {
        throw new Error(
          `Mandatory filled-background color "${mandatoryColor.id}" is missing from selected palette.`
        );
      }

      return recolorCell(cell, exactColor);
    })
  );
}

function buildUsedPatternPalette(
  selectedPalette: BeadColor[],
  usedColorIds: Set<string>
): BeadColor[] {
  const selectedById = new Map<string, BeadColor>();

  for (const color of selectedPalette) {
    if (selectedById.has(color.id)) {
      throw new Error(`Selected palette contains duplicate color ID "${color.id}".`);
    }

    selectedById.set(color.id, color);
  }

  for (const colorId of usedColorIds) {
    if (!selectedById.has(colorId)) {
      throw new Error(`Used pattern color "${colorId}" is missing from selected palette.`);
    }
  }

  return selectedPalette.filter((color) => usedColorIds.has(color.id));
}

export function generatePattern(
  imageData: ImageData,
  settings: PatternGenerationSettings,
  basePalette: BeadColor[]
): BeadPattern {
  if (imageData.width !== settings.width || imageData.height !== settings.height) {
    throw new Error("ImageData dimensions must match generator settings.");
  }

  return generatePatternFromSamples(imageDataToSamples(imageData), settings, basePalette);
}

export function selectPaletteFromImageData(
  imageData: ImageData,
  maxColors: number,
  basePalette: BeadColor[]
): BeadColor[] {
  return selectPatternPalette(imageDataToSamples(imageData), maxColors, basePalette, "photo");
}

function imageDataToSamples(imageData: ImageData): GridSample[][] {
  return Array.from({ length: imageData.height }, (_, y) =>
    Array.from({ length: imageData.width }, (_, x) => {
      const rgb = readPixel(imageData, x, y);

      return {
        candidates: [
          {
            kind: "color" as const,
            rgb,
            coverage: 1,
            score: 1,
            protected: true
          }
        ],
        confidence: 1,
        edgeCoverage: 0,
        backgroundCoverage: 0,
        isEmpty: false
      };
    })
  );
}

function labelSamples(samples: GridSample[][], palette: BeadColor[]): PatternCell[][] {
  const nearestCache = new Map<string, BeadColor>();

  return samples.map((row, y) =>
    row.map((sample, x) => {
      if (sample.isEmpty) {
        return {
          x,
          y,
          colorId: "__empty__",
          code: "",
          hex: "#FFFFFF",
          isEmpty: true
        };
      }

      const candidate = sample.candidates[0];
      const color = findNearestPerceptualColor(
        candidate?.rgb ?? { r: 255, g: 255, b: 255 },
        palette,
        nearestCache
      );

      return {
        x,
        y,
        colorId: color.id,
        code: color.code,
        hex: color.hex
      };
    })
  );
}

function applyExplicitCleanup(
  cells: PatternCell[][],
  settings: PatternGenerationSettings,
  palette: BeadColor[]
): PatternCell[][] {
  const rareMerged = mergeRareColors(cells, settings.smallColorMergeCount, palette);

  return mergeSurroundedIslands(rareMerged, settings.isolatedCleanupCount, palette);
}

function mergeRareColors(
  cells: PatternCell[][],
  threshold: number,
  palette: BeadColor[]
): PatternCell[][] {
  if (!Number.isInteger(threshold) || threshold <= 0) {
    return cells;
  }

  const counts = countColors(cells);
  const commonColors = palette.filter((color) => (counts[color.id] ?? 0) >= threshold);

  if (commonColors.length === 0) {
    return cells;
  }

  const replacements = new Map<string, BeadColor>();

  for (const color of palette) {
    const count = counts[color.id] ?? 0;

    if (count > 0 && count < threshold) {
      replacements.set(color.id, findNearestPerceptualColor(color.rgb, commonColors));
    }
  }

  return cells.map((row) =>
    row.map((cell) => {
      const replacement = replacements.get(cell.colorId);
      return replacement ? recolorCell(cell, replacement) : cell;
    })
  );
}

function mergeSurroundedIslands(
  cells: PatternCell[][],
  threshold: number,
  palette: BeadColor[]
): PatternCell[][] {
  if (!Number.isInteger(threshold) || threshold <= 0) {
    return cells;
  }

  const paletteById = new Map(palette.map((color) => [color.id, color]));
  const width = cells[0]?.length ?? 0;
  const visited = new Uint8Array(width * cells.length);
  const replacements = new Map<string, BeadColor>();

  for (const row of cells) {
    for (const cell of row) {
      const index = cell.y * width + cell.x;

      if (cell.isEmpty || visited[index] === 1) {
        continue;
      }

      const component = collectComponent(cells, cell.x, cell.y, cell.colorId, visited, width);

      if (component.length > threshold) {
        continue;
      }

      const boundaryCounts = countBoundaryColors(cells, component, cell.colorId);
      const boundaryTotal = [...boundaryCounts.values()].reduce((sum, count) => sum + count, 0);
      const dominant = [...boundaryCounts.entries()].sort((a, b) => b[1] - a[1])[0];

      if (!dominant || dominant[1] < 4 || dominant[1] / Math.max(1, boundaryTotal) < 0.72) {
        continue;
      }

      const replacement = paletteById.get(dominant[0]);

      if (!replacement) {
        continue;
      }

      for (const point of component) {
        replacements.set(cellKey(point.x, point.y), replacement);
      }
    }
  }

  return cells.map((row) =>
    row.map((cell) => {
      const replacement = replacements.get(cellKey(cell.x, cell.y));
      return replacement ? recolorCell(cell, replacement) : cell;
    })
  );
}

function collectComponent(
  cells: PatternCell[][],
  startX: number,
  startY: number,
  colorId: string,
  visited: Uint8Array,
  width: number
): Array<{ x: number; y: number }> {
  const startIndex = startY * width + startX;
  const queue = [startIndex];
  const component: Array<{ x: number; y: number }> = [];
  visited[startIndex] = 1;

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const currentIndex = queue[queueIndex];
    const currentY = Math.floor(currentIndex / width);
    const currentX = currentIndex - currentY * width;
    component.push({ x: currentX, y: currentY });

    for (const [x, y] of [
      [currentX + 1, currentY],
      [currentX - 1, currentY],
      [currentX, currentY + 1],
      [currentX, currentY - 1]
    ]) {
      const next = cells[y]?.[x];

      if (!next || next.colorId !== colorId) continue;

      const nextIndex = y * width + x;
      if (visited[nextIndex] === 1) continue;

      visited[nextIndex] = 1;
      queue.push(nextIndex);
    }
  }

  return component;
}

function countBoundaryColors(
  cells: PatternCell[][],
  component: Array<{ x: number; y: number }>,
  colorId: string
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const point of component) {
    for (const [x, y] of [
      [point.x + 1, point.y],
      [point.x - 1, point.y],
      [point.x, point.y + 1],
      [point.x, point.y - 1]
    ]) {
      const neighbor = cells[y]?.[x];

      if (!neighbor || neighbor.isEmpty || neighbor.colorId === colorId) continue;
      counts.set(neighbor.colorId, (counts.get(neighbor.colorId) ?? 0) + 1);
    }
  }

  return counts;
}

function recolorCell(cell: PatternCell, color: BeadColor): PatternCell {
  return { ...cell, colorId: color.id, code: color.code, hex: color.hex };
}

function validateSampleDimensions(samples: GridSample[][], width: number, height: number): void {
  if (samples.length !== height || samples.some((row) => row.length !== width)) {
    throw new Error("Sample dimensions must match generator settings.");
  }
}

function readPixel(imageData: ImageData, x: number, y: number): RgbColor {
  const index = (y * imageData.width + x) * 4;
  return {
    r: imageData.data[index] ?? 0,
    g: imageData.data[index + 1] ?? 0,
    b: imageData.data[index + 2] ?? 0
  };
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}
