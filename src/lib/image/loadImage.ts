export const MAX_SOURCE_PIXELS = 16_000_000;

const MALFORMED_HEADER_ERROR = "Image header is malformed or unsupported.";
const OVERSIZED_IMAGE_ERROR =
  "\u56fe\u7247\u50cf\u7d20\u8fc7\u5927\uff0c\u8bf7\u4e0a\u4f20 1600 \u4e07\u50cf\u7d20\u4ee5\u5185\u7684\u56fe\u7247\u3002";
const IMAGE_LOAD_ERROR =
  "\u56fe\u7247\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u6362\u4e00\u5f20\u56fe\u7247\u91cd\u8bd5\u3002";

export type LoadedImage = {
  image: HTMLImageElement;
  previewUrl: string;
};

export type ImageDimensions = {
  width: number;
  height: number;
};

export async function readImageDimensions(file: File): Promise<ImageDimensions> {
  const dimensions = parseImageDimensions(new Uint8Array(await file.arrayBuffer()));

  if (!dimensions || !hasValidDimensions(dimensions)) {
    throw new Error(MALFORMED_HEADER_ERROR);
  }

  return dimensions;
}

export async function loadImageFromFile(file: File): Promise<LoadedImage> {
  const dimensions = await readImageDimensions(file);

  if (exceedsPixelLimit(dimensions.width, dimensions.height)) {
    throw new Error(OVERSIZED_IMAGE_ERROR);
  }

  return new Promise((resolve, reject) => {
    const previewUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;

      if (exceedsPixelLimit(width, height)) {
        URL.revokeObjectURL(previewUrl);
        reject(new Error(OVERSIZED_IMAGE_ERROR));
        return;
      }

      resolve({ image, previewUrl });
    };

    image.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      reject(new Error(IMAGE_LOAD_ERROR));
    };

    image.decoding = "async";
    image.src = previewUrl;
  });
}

function parseImageDimensions(bytes: Uint8Array): ImageDimensions | null {
  return parsePng(bytes) ?? parseJpeg(bytes) ?? parseWebp(bytes);
}

function parsePng(bytes: Uint8Array): ImageDimensions | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

  if (
    bytes.length < 33 ||
    !matches(bytes, 0, signature) ||
    viewOf(bytes).getUint32(8) !== 13 ||
    !matchesAscii(bytes, 12, "IHDR")
  ) {
    return null;
  }

  const view = viewOf(bytes);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function parseJpeg(bytes: Uint8Array): ImageDimensions | null {
  if (!matches(bytes, 0, [0xff, 0xd8])) {
    return null;
  }

  const view = viewOf(bytes);
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      return null;
    }

    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }

    if (offset >= bytes.length) return null;

    const marker = bytes[offset];
    offset += 1;

    if (marker === 0 || marker === 0xd8) {
      return null;
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (marker === 0xd9 || marker === 0xda || offset + 2 > bytes.length) {
      return null;
    }

    const segmentLength = view.getUint16(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      return null;
    }

    if (isStartOfFrame(marker)) {
      if (segmentLength < 8) return null;
      const componentCount = bytes[offset + 7];
      if (componentCount === 0 || segmentLength !== 8 + 3 * componentCount) {
        return null;
      }
      return {
        height: view.getUint16(offset + 3),
        width: view.getUint16(offset + 5)
      };
    }

    offset += segmentLength;
  }

  return null;
}

function parseWebp(bytes: Uint8Array): ImageDimensions | null {
  if (
    bytes.length < 20 ||
    !matchesAscii(bytes, 0, "RIFF") ||
    !matchesAscii(bytes, 8, "WEBP")
  ) {
    return null;
  }

  const view = viewOf(bytes);
  const riffEnd = view.getUint32(4, true) + 8;
  if (riffEnd !== bytes.length) return null;

  const chunkLength = view.getUint32(16, true);
  const paddedChunkLength = chunkLength + (chunkLength & 1);
  if (20 + paddedChunkLength > riffEnd) return null;

  if (matchesAscii(bytes, 12, "VP8X")) {
    if (chunkLength !== 10) return null;
    return {
      width: readUint24(bytes, 24) + 1,
      height: readUint24(bytes, 27) + 1
    };
  }

  if (matchesAscii(bytes, 12, "VP8 ")) {
    if (
      chunkLength < 10 ||
      (bytes[20] & 1) !== 0 ||
      !matches(bytes, 23, [0x9d, 0x01, 0x2a])
    ) {
      return null;
    }
    return {
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff
    };
  }

  if (matchesAscii(bytes, 12, "VP8L")) {
    if (chunkLength < 5 || bytes[20] !== 0x2f) return null;
    const bits = view.getUint32(21, true);
    if ((bits >>> 29) !== 0) return null;
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >>> 14) & 0x3fff) + 1
    };
  }

  return null;
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function matches(bytes: Uint8Array, offset: number, expected: number[]): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function matchesAscii(bytes: Uint8Array, offset: number, expected: string): boolean {
  return [...expected].every(
    (value, index) => bytes[offset + index] === value.charCodeAt(0)
  );
}

function readUint24(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
}

function hasValidDimensions({ width, height }: ImageDimensions): boolean {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0;
}

function exceedsPixelLimit(width: number, height: number): boolean {
  return width > MAX_SOURCE_PIXELS / height;
}
