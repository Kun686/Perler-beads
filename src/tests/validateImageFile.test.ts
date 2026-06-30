import { describe, expect, test } from "vitest";
import { MAX_IMAGE_FILE_SIZE, validateImageFile } from "../lib/validation/validateImageFile";

describe("validateImageFile", () => {
  test("accepts PNG", () => {
    expect(validateImageFile(new File(["x"], "image.png", { type: "image/png" }))).toEqual({
      ok: true
    });
  });

  test("accepts JPG", () => {
    expect(validateImageFile(new File(["x"], "image.jpg", { type: "image/jpeg" }))).toEqual({
      ok: true
    });
  });

  test("accepts WEBP", () => {
    expect(validateImageFile(new File(["x"], "image.webp", { type: "image/webp" }))).toEqual({
      ok: true
    });
  });

  test("rejects SVG", () => {
    expect(validateImageFile(new File(["x"], "image.svg", { type: "image/svg+xml" }))).toEqual({
      ok: false,
      message: "不支持的文件格式，请上传 PNG、JPG、JPEG 或 WEBP 图片。"
    });
  });

  test("rejects files above the size limit", () => {
    const oversized = new File(
      [new Uint8Array(MAX_IMAGE_FILE_SIZE + 1)],
      "large.png",
      { type: "image/png" }
    );

    expect(validateImageFile(oversized)).toEqual({
      ok: false,
      message: "图片文件过大，请上传 10MB 以内的图片。"
    });
  });
});
