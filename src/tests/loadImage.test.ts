import { afterEach, describe, expect, test, vi } from "vitest";
import {
  loadImageFromFile,
  readImageDimensions
} from "../lib/image/loadImage";

const originalImage = globalThis.Image;
const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.Image = originalImage;
  URL.createObjectURL = originalCreateObjectUrl;
  URL.revokeObjectURL = originalRevokeObjectUrl;
});

describe("readImageDimensions", () => {
  test.each([
    ["PNG", png(4_000, 4_000), "image/png"],
    ["JPEG", jpeg(4_000, 4_000), "image/jpeg"],
    ["WebP VP8X", webpVp8x(4_000, 4_000), "image/webp"],
    ["WebP VP8", webpVp8(4_000, 4_000), "image/webp"],
    ["WebP VP8L", webpVp8l(4_000, 4_000), "image/webp"]
  ])("parses boundary-sized %s dimensions", async (_label, bytes, type) => {
    await expect(readImageDimensions(file(bytes, type))).resolves.toEqual({
      width: 4_000,
      height: 4_000
    });
  });

  test.each([
    ["PNG", png(4_001, 4_000), "image/png"],
    ["JPEG", jpeg(4_001, 4_000), "image/jpeg"],
    ["WebP", webpVp8x(4_001, 4_000), "image/webp"]
  ])("rejects oversized %s before browser decode", async (_label, bytes, type) => {
    const createObjectUrl = vi.fn(() => "blob:preview");
    const ImageMock = vi.fn();
    URL.createObjectURL = createObjectUrl;
    globalThis.Image = ImageMock as unknown as typeof Image;

    await expect(loadImageFromFile(file(bytes, type))).rejects.toThrow("1600");
    expect(createObjectUrl).not.toHaveBeenCalled();
    expect(ImageMock).not.toHaveBeenCalled();
  });

  test.each([
    ["truncated PNG", png(20, 20).slice(0, 23), "image/png"],
    ["truncated JPEG", jpeg(20, 20).slice(0, 8), "image/jpeg"],
    ["truncated WebP", webpVp8x(20, 20).slice(0, 22), "image/webp"],
    ["unsupported bytes", new Uint8Array([1, 2, 3, 4]), "image/png"]
  ])("fails malformed %s with a deterministic load error", async (_label, bytes, type) => {
    await expect(readImageDimensions(file(bytes, type))).rejects.toThrow(
      "Image header is malformed or unsupported."
    );
  });
});

describe("loadImageFromFile", () => {
  test.each([
    ["PNG", png(4_000, 4_000), "image/png"],
    ["JPEG", jpeg(4_000, 4_000), "image/jpeg"],
    ["WebP VP8X", webpVp8x(4_000, 4_000), "image/webp"],
    ["WebP VP8", webpVp8(4_000, 4_000), "image/webp"],
    ["WebP VP8L", webpVp8l(4_000, 4_000), "image/webp"]
  ])("loads boundary-sized %s at exactly 16,000,000 pixels", async (_label, bytes, type) => {
    installSuccessfulDecode(4_000, 4_000);

    await expect(loadImageFromFile(file(bytes, type))).resolves.toMatchObject({
      previewUrl: "blob:preview"
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(globalThis.Image).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["Image construction", () => {
      globalThis.Image = vi.fn(() => {
        throw new Error("constructor failed");
      }) as unknown as typeof Image;
    }],
    ["image source assignment", () => {
      class ThrowingSourceImage {
        decoding = "auto";
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;

        set src(_value: string) {
          throw new Error("source failed");
        }
      }

      globalThis.Image = ThrowingSourceImage as unknown as typeof Image;
    }]
  ])("revokes its object URL when %s fails synchronously", async (_label, installFailure) => {
    const revokeObjectUrl = vi.fn();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = revokeObjectUrl;
    installFailure();

    await expect(loadImageFromFile(file(png(20, 20), "image/png")))
      .rejects.toThrow("图片加载失败");
    expect(revokeObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:preview");
  });

  test.each([
    ["PNG with a zero IHDR length", pngWithIhdrLength(20, 20, 0), "image/png"],
    ["PNG truncated before the complete IHDR chunk", png(20, 20).slice(0, 32), "image/png"],
    ["PNG with an illegal depth and color-type pair", pngWithHeaderByte(20, 20, 24, 4), "image/png"],
    ["PNG with a reserved color type", pngWithHeaderByte(20, 20, 25, 1), "image/png"],
    ["PNG with an unknown compression method", pngWithHeaderByte(20, 20, 26, 1), "image/png"],
    ["PNG with an unknown filter method", pngWithHeaderByte(20, 20, 27, 1), "image/png"],
    ["PNG with an unknown interlace method", pngWithHeaderByte(20, 20, 28, 2), "image/png"],
    ["PNG with a mismatched IHDR CRC", pngWithBadIhdrCrc(20, 20), "image/png"],
    ["JPEG with an incomplete SOF component field", jpegWithShortSof(20, 20), "image/jpeg"],
    ["JPEG with inconsistent SOF component records", jpegWithComponentMismatch(20, 20), "image/jpeg"],
    ["JPEG with a missing marker prefix", jpegWithBareSofMarker(20, 20), "image/jpeg"],
    ["JPEG baseline SOF with 12-bit precision", jpegWithByte(20, 20, 12, 12), "image/jpeg"],
    ["JPEG SOF with zero components", jpegWithByte(20, 20, 17, 0), "image/jpeg"],
    ["JPEG SOF with duplicate component IDs", jpegWithDuplicateComponentIds(20, 20), "image/jpeg"],
    ["JPEG SOF with a zero horizontal sampling factor", jpegWithByte(20, 20, 19, 0x01), "image/jpeg"],
    ["JPEG SOF with an out-of-range sampling factor", jpegWithByte(20, 20, 19, 0x51), "image/jpeg"],
    ["JPEG SOF with an out-of-range quantization table", jpegWithByte(20, 20, 20, 4), "image/jpeg"],
    ["WebP with a RIFF size past EOF", webpWithRiffSizePastEof(20, 20), "image/webp"],
    ["WebP with a missing odd-chunk padding byte", webpVp8lMissingPadding(20, 20), "image/webp"],
    ["WebP with a nonzero odd-chunk padding byte", webpVp8lInvalidPadding(20, 20), "image/webp"],
    ["WebP VP8X with reserved flag bits", webpVp8xReservedFlag(20, 20), "image/webp"],
    ["WebP VP8X with reserved payload bytes", webpVp8xReservedPayload(20, 20), "image/webp"],
    ["WebP VP8 inter frame", webpVp8InterFrame(20, 20), "image/webp"],
    ["WebP VP8 with an undefined version", webpVp8InvalidVersion(20, 20), "image/webp"],
    ["WebP VP8 hidden frame", webpVp8HiddenFrame(20, 20), "image/webp"],
    ["WebP VP8 with a partition past the chunk", webpVp8PartitionPastChunk(20, 20), "image/webp"],
    ["WebP VP8 with a bad start code", webpVp8BadStartCode(20, 20), "image/webp"],
    ["WebP VP8L with a nonzero version", webpVp8lInvalidVersion(20, 20), "image/webp"]
  ])("rejects malformed %s before browser decode", async (_label, bytes, type) => {
    await expectRejectedBeforeDecode(bytes, type);
  });

  test("retains the post-decode source pixel guard", async () => {
    const revokeObjectUrl = vi.fn();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = revokeObjectUrl;

    class OversizedDecodedImage {
      naturalWidth = 4_001;
      naturalHeight = 4_000;
      width = 4_001;
      height = 4_000;
      decoding = "auto";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    globalThis.Image = OversizedDecodedImage as unknown as typeof Image;

    await expect(loadImageFromFile(file(png(20, 20), "image/png"))).rejects.toThrow("1600");
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:preview");
  });
});

function file(bytes: Uint8Array, type: string): File {
  return new File([Uint8Array.from(bytes).buffer], "fixture", { type });
}

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  bytes.set([8, 6, 0, 0, 0], 24);
  writePngIhdrCrc(bytes);
  return bytes;
}

function pngWithHeaderByte(
  width: number,
  height: number,
  offset: number,
  value: number
): Uint8Array {
  const bytes = png(width, height);
  bytes[offset] = value;
  writePngIhdrCrc(bytes);
  return bytes;
}

function pngWithBadIhdrCrc(width: number, height: number): Uint8Array {
  const bytes = png(width, height);
  bytes[32] ^= 1;
  return bytes;
}

function pngWithIhdrLength(width: number, height: number, length: number): Uint8Array {
  const bytes = png(width, height);
  new DataView(bytes.buffer).setUint32(8, length);
  return bytes;
}

type JpegComponent = { id: number; sampling: number; table: number };

function jpeg(
  width: number,
  height: number,
  components: JpegComponent[] = [{ id: 1, sampling: 0x11, table: 0 }]
): Uint8Array {
  const segmentLength = 8 + components.length * 3;
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, (segmentLength >>> 8) & 0xff, segmentLength & 0xff, 0x08,
    (height >>> 8) & 0xff, height & 0xff,
    (width >>> 8) & 0xff, width & 0xff,
    components.length,
    ...components.flatMap(({ id, sampling, table }) => [id, sampling, table])
  ]);
}

function jpegWithByte(width: number, height: number, offset: number, value: number): Uint8Array {
  const bytes = jpeg(width, height);
  bytes[offset] = value;
  return bytes;
}

function jpegWithDuplicateComponentIds(width: number, height: number): Uint8Array {
  const bytes = jpeg(width, height, [
    { id: 1, sampling: 0x11, table: 0 },
    { id: 2, sampling: 0x11, table: 1 }
  ]);
  bytes[21] = 1;
  return bytes;
}

function jpegWithShortSof(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08,
    (height >>> 8) & 0xff, height & 0xff,
    (width >>> 8) & 0xff, width & 0xff
  ]);
}

function jpegWithComponentMismatch(width: number, height: number): Uint8Array {
  const bytes = jpeg(width, height);
  bytes[17] = 2;
  return bytes;
}

function jpegWithBareSofMarker(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xc0, 0x00, 0x0b, 0x08,
    (height >>> 8) & 0xff, height & 0xff,
    (width >>> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00
  ]);
}

function webpVp8x(width: number, height: number): Uint8Array {
  const payload = new Uint8Array(10);
  writeUint24(payload, 4, width - 1);
  writeUint24(payload, 7, height - 1);
  return webpChunk("VP8X", payload);
}

function webpVp8(width: number, height: number): Uint8Array {
  const payload = new Uint8Array(10);
  payload.set([0x10, 0, 0, 0x9d, 0x01, 0x2a], 0);
  new DataView(payload.buffer).setUint16(6, width, true);
  new DataView(payload.buffer).setUint16(8, height, true);
  return webpChunk("VP8 ", payload);
}

function webpVp8InterFrame(width: number, height: number): Uint8Array {
  const bytes = webpVp8(width, height);
  bytes[20] |= 1;
  return bytes;
}

function webpVp8InvalidVersion(width: number, height: number): Uint8Array {
  const bytes = webpVp8(width, height);
  bytes[20] |= 0x08;
  return bytes;
}

function webpVp8HiddenFrame(width: number, height: number): Uint8Array {
  const bytes = webpVp8(width, height);
  bytes[20] &= ~0x10;
  return bytes;
}

function webpVp8PartitionPastChunk(width: number, height: number): Uint8Array {
  const bytes = webpVp8(width, height);
  bytes[20] |= 0x20;
  return bytes;
}

function webpVp8BadStartCode(width: number, height: number): Uint8Array {
  const bytes = webpVp8(width, height);
  bytes[23] ^= 1;
  return bytes;
}

function webpVp8l(width: number, height: number): Uint8Array {
  const payload = new Uint8Array(5);
  payload[0] = 0x2f;
  new DataView(payload.buffer).setUint32(
    1,
    (width - 1) | ((height - 1) << 14),
    true
  );
  return webpChunk("VP8L", payload);
}

function webpVp8lInvalidVersion(width: number, height: number): Uint8Array {
  const bytes = webpVp8l(width, height);
  bytes[24] |= 0x20;
  return bytes;
}

function webpVp8lMissingPadding(width: number, height: number): Uint8Array {
  const bytes = webpVp8l(width, height).slice(0, -1);
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  return bytes;
}

function webpVp8lInvalidPadding(width: number, height: number): Uint8Array {
  const bytes = webpVp8l(width, height);
  bytes[bytes.length - 1] = 1;
  return bytes;
}

function webpVp8xReservedFlag(width: number, height: number): Uint8Array {
  const bytes = webpVp8x(width, height);
  bytes[20] = 0x80;
  return bytes;
}

function webpVp8xReservedPayload(width: number, height: number): Uint8Array {
  const bytes = webpVp8x(width, height);
  bytes[21] = 1;
  return bytes;
}

function webpWithRiffSizePastEof(width: number, height: number): Uint8Array {
  const bytes = webpVp8x(width, height);
  new DataView(bytes.buffer).setUint32(4, bytes.length + 1_000, true);
  return bytes;
}

function webpChunk(kind: string, payload: Uint8Array): Uint8Array {
  const paddedLength = payload.length + (payload.length % 2);
  const bytes = new Uint8Array(20 + paddedLength);
  writeAscii(bytes, 0, "RIFF");
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  writeAscii(bytes, 8, "WEBP");
  writeAscii(bytes, 12, kind);
  new DataView(bytes.buffer).setUint32(16, payload.length, true);
  bytes.set(payload, 20);
  return bytes;
}

function writeUint24(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
}

function writeAscii(bytes: Uint8Array, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    bytes[offset + index] = value.charCodeAt(index);
  }
}

function writePngIhdrCrc(bytes: Uint8Array): void {
  let crc = 0xffffffff;

  for (let index = 12; index <= 28; index += 1) {
    crc ^= bytes[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
    }
  }

  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    .setUint32(29, (crc ^ 0xffffffff) >>> 0);
}

async function expectRejectedBeforeDecode(bytes: Uint8Array, type: string): Promise<void> {
  const createObjectUrl = vi.fn(() => "blob:preview");
  const ImageMock = vi.fn(() => {
    throw new Error("browser decode was touched");
  });
  URL.createObjectURL = createObjectUrl;
  globalThis.Image = ImageMock as unknown as typeof Image;

  await expect(loadImageFromFile(file(bytes, type))).rejects.toThrow(
    "Image header is malformed or unsupported."
  );
  expect(createObjectUrl).not.toHaveBeenCalled();
  expect(ImageMock).not.toHaveBeenCalled();
}

function installSuccessfulDecode(width: number, height: number): void {
  URL.createObjectURL = vi.fn(() => "blob:preview");

  const ImageMock = vi.fn(function MockImage(this: {
    naturalWidth: number;
    naturalHeight: number;
    width: number;
    height: number;
    decoding: string;
    onload: (() => void) | null;
  }) {
    this.naturalWidth = width;
    this.naturalHeight = height;
    this.width = width;
    this.height = height;
    this.decoding = "auto";
    this.onload = null;
    Object.defineProperty(this, "src", {
      set: () => queueMicrotask(() => this.onload?.())
    });
  });

  globalThis.Image = ImageMock as unknown as typeof Image;
}
