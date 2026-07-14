import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ForwardedRef
} from "react";
import { ImagePlus } from "lucide-react";
import { loadImageFromFile } from "../lib/image/loadImage";
import { validateImageFile } from "../lib/validation/validateImageFile";
import type { LoadedImage } from "../lib/image/loadImage";
import type { ValidationResult } from "../lib/validation/validateImageFile";

type ImageUploaderProps = {
  previewUrl: string | null;
  uploadedFile: File | null;
  onLoaded: (file: File, image: HTMLImageElement, previewUrl: string) => void;
  onError: (message: string) => void;
};

export type ImageUploaderHandle = {
  openFilePicker: () => void;
};

export type UploadRequestControllerOptions = {
  validate: (file: File) => ValidationResult;
  load: (file: File) => Promise<LoadedImage>;
  onLoaded: (file: File, image: HTMLImageElement, previewUrl: string) => void;
  onError: (message: string) => void;
  onLoadingChange: (isLoading: boolean) => void;
  revokeObjectUrl: (url: string) => void;
};

export type UploadRequestController = {
  processFile: (file: File) => Promise<void>;
  activate: () => void;
  dispose: () => void;
};

export function createUploadRequestController(
  options: UploadRequestControllerOptions
): UploadRequestController {
  let requestGeneration = 0;
  let isDisposed = false;

  function isCurrent(requestId: number): boolean {
    return !isDisposed && requestId === requestGeneration;
  }

  return {
    async processFile(file) {
      const requestId = ++requestGeneration;
      const validation = options.validate(file);

      if (!validation.ok) {
        options.onLoadingChange(false);
        options.onError(validation.message);
        return;
      }

      options.onLoadingChange(true);

      try {
        const loaded = await options.load(file);

        if (!isCurrent(requestId)) {
          options.revokeObjectUrl(loaded.previewUrl);
          return;
        }

        options.onLoaded(file, loaded.image, loaded.previewUrl);
      } catch (error) {
        if (isCurrent(requestId)) {
          options.onError(
            error instanceof Error
              ? error.message
              : "\u56fe\u7247\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u6362\u4e00\u5f20\u56fe\u7247\u91cd\u8bd5\u3002"
          );
        }
      } finally {
        if (isCurrent(requestId)) {
          options.onLoadingChange(false);
        }
      }
    },
    activate() {
      isDisposed = false;
    },
    dispose() {
      isDisposed = true;
      requestGeneration += 1;
    }
  };
}

function ImageUploaderComponent({
  previewUrl,
  uploadedFile,
  onLoaded,
  onError
}: ImageUploaderProps, ref: ForwardedRef<ImageUploaderHandle>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const callbacksRef = useRef({ onLoaded, onError });
  callbacksRef.current = { onLoaded, onError };
  const controllerRef = useRef<UploadRequestController | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = createUploadRequestController({
      validate: validateImageFile,
      load: loadImageFromFile,
      onLoaded: (...args) => callbacksRef.current.onLoaded(...args),
      onError: (message) => callbacksRef.current.onError(message),
      onLoadingChange: setIsLoading,
      revokeObjectUrl: (url) => URL.revokeObjectURL(url)
    });
  }

  const controller = controllerRef.current;

  useEffect(() => {
    controller.activate();
    return () => controller.dispose();
  }, [controller]);

  useImperativeHandle(ref, () => ({
    openFilePicker() {
      inputRef.current?.click();
    }
  }), []);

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
          void controller.processFile(file);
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
            void controller.processFile(file);
          }

          event.currentTarget.value = "";
        }}
      />

      {previewUrl ? (
        <div className="source-summary">
          <img src={previewUrl} alt="上传图片预览" />
          <div className="source-file-copy">
            <strong className="source-file-name">{uploadedFile?.name}</strong>
            <span>{uploadedFile ? `${(uploadedFile.size / 1024 / 1024).toFixed(2)} MB` : "图片已读取"}</span>
            <button
              type="button"
              className="source-change-button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus size={14} aria-hidden="true" />
              {isLoading ? "读取中..." : "重新选择图片"}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="primary-button" onClick={() => inputRef.current?.click()}>
          <ImagePlus size={18} aria-hidden="true" />
          {isLoading ? "读取中..." : "选择图片"}
        </button>
      )}
      <p className="upload-hint">支持 JPG / PNG / WEBP，建议上传清晰正方形图片。</p>
    </section>
  );
}

export const ImageUploader = forwardRef<ImageUploaderHandle, ImageUploaderProps>(
  ImageUploaderComponent
);
