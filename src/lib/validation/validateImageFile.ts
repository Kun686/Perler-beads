export const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024;

const acceptedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export type ValidationResult = { ok: true } | { ok: false; message: string };

export function validateImageFile(file: File): ValidationResult {
  if (!acceptedTypes.has(file.type)) {
    return {
      ok: false,
      message: "不支持的文件格式，请上传 PNG、JPG、JPEG 或 WEBP 图片。"
    };
  }

  if (file.size > MAX_IMAGE_FILE_SIZE) {
    return {
      ok: false,
      message: "图片文件过大，请上传 10MB 以内的图片。"
    };
  }

  return { ok: true };
}
