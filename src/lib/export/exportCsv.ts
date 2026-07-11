import type { BeadPattern } from "../../types/pattern";

export function buildMaterialsCsv(pattern: BeadPattern): string {
  const rows = getSortedPaletteRows(pattern).map((color) =>
    [color.code, color.name, color.hex, String(pattern.colorCounts[color.id] ?? 0)]
      .map(escapeCsvValue)
      .join(",")
  );

  return ["Code,Name,Hex,Count", ...rows].join("\n");
}

export function downloadMaterialsCsv(pattern: BeadPattern): void {
  const blob = new Blob([buildMaterialsCsv(pattern)], {
    type: "text/csv;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `bead-materials-${pattern.width}x${pattern.height}.csv`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getSortedPaletteRows(pattern: BeadPattern) {
  return [...pattern.palette]
    .filter((color) => (pattern.colorCounts[color.id] ?? 0) > 0)
    .sort(
      (a, b) =>
        (pattern.colorCounts[b.id] ?? 0) - (pattern.colorCounts[a.id] ?? 0) ||
        a.code.localeCompare(b.code)
    );
}

function escapeCsvValue(value: string): string {
  if (!/[",\n]/.test(value)) {
    return value;
  }

  return `"${value.replaceAll('"', '""')}"`;
}
