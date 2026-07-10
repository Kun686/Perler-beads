import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { loadImageFromFile } from "../lib/image/loadImage";
import { validateImageFile } from "../lib/validation/validateImageFile";

type ImageUploaderProps = {
  previewUrl: string | null;
  uploadedFile: File | null;
  onLoaded: (file: File, image: HTMLImageElement, previewUrl: string) => void;
  onError: (message: string) => void;
};

export function ImageUploader({
  previewUrl,
  uploadedFile,
  onLoaded,
  onError
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function processFile(file: File) {
    const validation = validateImageFile(file);

    if (!validation.ok) {
      onError(validation.message);
      return;
    }

    setIsLoading(true);

    try {
      const { image, previewUrl: nextPreviewUrl } = await loadImageFromFile(file);
      onLoaded(file, image, nextPreviewUrl);
    } catch (error) {
      onError(error instanceof Error ? error.message : "图片加载失败，请换一张图片重试。");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section
      className={`upload-box${isDragging ? " is-dragging" : ""}`}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault();
        setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const [file] = Array.from(event.dataTransfer.files);

        if (file) {
          void processFile(file);
        }
      }}
    >
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            void processFile(file);
          }

          event.currentTarget.value = "";
        }}
      />

      <div className="upload-actions">
        <button type="button" className="primary-button" onClick={() => inputRef.current?.click()}>
          <ImagePlus size={18} aria-hidden="true" />
          {isLoading ? "读取中..." : "选择图片"}
        </button>
        <p>支持 JPG / PNG / WEBP，建议上传清晰正方形图片。</p>
      </div>

      {previewUrl ? (
        <figure className="source-preview">
          <img src={previewUrl} alt="上传图片预览" />
          <figcaption>
            {uploadedFile?.name}
            {uploadedFile ? ` · ${(uploadedFile.size / 1024 / 1024).toFixed(2)}MB` : ""}
          </figcaption>
        </figure>
      ) : null}
    </section>
  );
}
