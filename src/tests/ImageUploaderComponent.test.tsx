import { createRef, StrictMode } from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ImageUploader } from "../components/ImageUploader";
import type { LoadedImage } from "../lib/image/loadImage";

const uploaderMocks = vi.hoisted(() => ({ loadImageFromFile: vi.fn() }));

vi.mock("../lib/image/loadImage", () => ({
  loadImageFromFile: uploaderMocks.loadImageFromFile
}));

let renderer: TestRenderer.ReactTestRenderer | null;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => {
  renderer = null;
  uploaderMocks.loadImageFromFile.mockReset();
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  suppressRendererDeprecation();
});

afterEach(async () => {
  if (renderer) {
    await act(async () => renderer?.unmount());
  }
  vi.restoreAllMocks();
});

describe("ImageUploader React lifecycle", () => {
  test("exposes the existing native file input through its picker handle", async () => {
    const pickerRef = createRef<{ openFilePicker: () => void }>();
    const click = vi.fn();

    await act(async () => {
      renderer = TestRenderer.create(
        <ImageUploader
          ref={pickerRef}
          previewUrl={null}
          uploadedFile={null}
          onLoaded={vi.fn()}
          onError={vi.fn()}
        />,
        { createNodeMock: (element) => element.type === "input" ? { click } : {} }
      );
    });

    expect(renderer?.root.findAllByType("input")).toHaveLength(1);
    await act(async () => pickerRef.current?.openFilePicker());
    expect(click).toHaveBeenCalledOnce();
  });

  test("renders a compact source summary after an image is available", async () => {
    await act(async () => {
      renderer = TestRenderer.create(
        <ImageUploader
          previewUrl="blob:preview"
          uploadedFile={new File(["image"], "kitty.png", { type: "image/png" })}
          onLoaded={vi.fn()}
          onError={vi.fn()}
        />
      );
    });

    const summary = renderer?.root.findByProps({ className: "source-summary" });
    expect(summary?.findByType("img").props.alt).toBe("上传图片预览");
    expect(summary?.findByProps({ className: "source-file-name" }).children.join(""))
      .toBe("kitty.png");
    expect(summary?.findByProps({ className: "source-change-button" }).children.join(""))
      .toContain("重新选择图片");
  });

  test("disables replacement and reports loading while the new image is pending", async () => {
    const pending = deferred<LoadedImage>();
    uploaderMocks.loadImageFromFile.mockReturnValue(pending.promise);
    await mountExistingUploader();

    await chooseFile(imageFile("replacement.png"));

    const changeButton = renderer?.root.findByProps({ className: "source-change-button" });
    expect(changeButton?.props.disabled).toBe(true);
    expect(changeButton?.children.join("")).toContain("读取中...");

    pending.resolve(loaded("blob:replacement"));
    await act(async () => pending.promise);
  });

  test("accepts current work after StrictMode cleanup and effect replay", async () => {
    const pending = deferred<LoadedImage>();
    const onLoaded = vi.fn();
    uploaderMocks.loadImageFromFile.mockReturnValue(pending.promise);
    await mountUploader(onLoaded, vi.fn());

    await chooseFile(imageFile("strict.png"));
    pending.resolve(loaded("blob:strict"));
    await act(async () => pending.promise);

    expect(onLoaded).toHaveBeenCalledTimes(1);
    expect(onLoaded.mock.calls[0][0].name).toBe("strict.png");
  });

  test("unmount invalidates deferred work and revokes its eventual URL", async () => {
    const pending = deferred<LoadedImage>();
    const onLoaded = vi.fn();
    const onError = vi.fn();
    uploaderMocks.loadImageFromFile.mockReturnValue(pending.promise);
    await mountUploader(onLoaded, onError);
    await chooseFile(imageFile("pending.png"));

    await act(async () => renderer?.unmount());
    renderer = null;
    pending.resolve(loaded("blob:pending"));
    await act(async () => pending.promise);

    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:pending");
    expect(onLoaded).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

async function mountUploader(onLoaded: ReturnType<typeof vi.fn>, onError: ReturnType<typeof vi.fn>) {
  await act(async () => {
    renderer = TestRenderer.create(
      <StrictMode>
        <ImageUploader
          previewUrl={null}
          uploadedFile={null}
          onLoaded={onLoaded}
          onError={onError}
        />
      </StrictMode>
    );
  });
}

async function mountExistingUploader(): Promise<void> {
  await act(async () => {
    renderer = TestRenderer.create(
      <ImageUploader
        previewUrl="blob:preview"
        uploadedFile={imageFile("kitty.png")}
        onLoaded={vi.fn()}
        onError={vi.fn()}
      />
    );
  });
}

async function chooseFile(file: File): Promise<void> {
  const input = renderer?.root.findByType("input");
  expect(input).toBeDefined();
  await act(async () => {
    input?.props.onChange({
      target: { files: [file] },
      currentTarget: { value: file.name }
    });
  });
}

function imageFile(name: string): File {
  return new File(["image"], name, { type: "image/png" });
}

function loaded(previewUrl: string): LoadedImage {
  return { image: {} as HTMLImageElement, previewUrl };
}

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") {
      return;
    }
    original(...args);
  });
}
