export const MAX_SOURCE_PIXELS = 16_000_000;

export type LoadedImage = {
  image: HTMLImageElement;
  previewUrl: string;
};

export function loadImageFromFile(file: File): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const previewUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;

      if (width * height > MAX_SOURCE_PIXELS) {
        URL.revokeObjectURL(previewUrl);
        reject(new Error("图片像素过大，请上传 1600 万像素以内的图片。"));
        return;
      }

      resolve({ image, previewUrl });
    };

    image.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      reject(new Error("图片加载失败，请换一张图片重试。"));
    };

    image.decoding = "async";
    image.src = previewUrl;
  });
}
