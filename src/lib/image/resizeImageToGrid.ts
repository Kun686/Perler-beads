import type { CropMode } from "../../types/settings";

export function resizeImageToGrid(
  image: HTMLImageElement,
  width: number,
  height: number,
  cropMode: CropMode,
  backgroundColor: string
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    throw new Error("当前浏览器不支持 Canvas 处理。");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, width, height);

  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;

  if (cropMode === "stretch") {
    context.drawImage(image, 0, 0, width, height);
    return context.getImageData(0, 0, width, height);
  }

  const scale =
    cropMode === "cover"
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);

  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const dx = (width - drawWidth) / 2;
  const dy = (height - drawHeight) / 2;

  context.drawImage(image, dx, dy, drawWidth, drawHeight);

  return context.getImageData(0, 0, width, height);
}
