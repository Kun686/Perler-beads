import { describe, expect, test, vi } from "vitest";
import {
  createUploadRequestController,
  type UploadRequestControllerOptions
} from "../components/ImageUploader";
import type { LoadedImage } from "../lib/image/loadImage";

describe("ImageUploader request ordering", () => {
  test("revokes a stale successful load and reports only the newest success", async () => {
    const harness = createHarness();
    const first = deferred<LoadedImage>();
    const second = deferred<LoadedImage>();
    harness.loads.set("first.png", first);
    harness.loads.set("second.png", second);

    const firstRun = harness.controller.processFile(imageFile("first.png"));
    const secondRun = harness.controller.processFile(imageFile("second.png"));
    second.resolve(loaded("blob:second"));
    await secondRun;
    first.resolve(loaded("blob:first"));
    await firstRun;

    expect(harness.onLoaded).toHaveBeenCalledTimes(1);
    expect(harness.onLoaded.mock.calls[0][0].name).toBe("second.png");
    expect(harness.revokeObjectUrl).toHaveBeenCalledWith("blob:first");
    expect(harness.onError).not.toHaveBeenCalled();
  });

  test("ignores a stale failure while the current request remains loading", async () => {
    const harness = createHarness();
    const first = deferred<LoadedImage>();
    const second = deferred<LoadedImage>();
    harness.loads.set("first.png", first);
    harness.loads.set("second.png", second);

    const firstRun = harness.controller.processFile(imageFile("first.png"));
    const secondRun = harness.controller.processFile(imageFile("second.png"));
    first.reject(new Error("stale failure"));
    await firstRun;

    expect(harness.onError).not.toHaveBeenCalled();
    expect(harness.loadingChanges).toEqual([true, true]);

    second.reject(new Error("current failure"));
    await secondRun;
    expect(harness.onError).toHaveBeenCalledWith("current failure");
    expect(harness.loadingChanges).toEqual([true, true, false]);
  });

  test("an invalid newer selection cancels an older pending load", async () => {
    const harness = createHarness();
    const first = deferred<LoadedImage>();
    harness.loads.set("first.png", first);

    const firstRun = harness.controller.processFile(imageFile("first.png"));
    await harness.controller.processFile(new File(["x"], "invalid.svg", { type: "image/svg+xml" }));

    expect(harness.onError).toHaveBeenCalledWith("invalid file");
    expect(harness.loadingChanges).toEqual([true, false]);

    first.resolve(loaded("blob:first"));
    await firstRun;
    expect(harness.onLoaded).not.toHaveBeenCalled();
    expect(harness.revokeObjectUrl).toHaveBeenCalledWith("blob:first");
  });

  test("a stale success cannot clear the current loading state", async () => {
    const harness = createHarness();
    const first = deferred<LoadedImage>();
    const second = deferred<LoadedImage>();
    harness.loads.set("first.png", first);
    harness.loads.set("second.png", second);

    const firstRun = harness.controller.processFile(imageFile("first.png"));
    const secondRun = harness.controller.processFile(imageFile("second.png"));
    first.resolve(loaded("blob:first"));
    await firstRun;
    expect(harness.loadingChanges).toEqual([true, true]);

    second.resolve(loaded("blob:second"));
    await secondRun;
    expect(harness.loadingChanges).toEqual([true, true, false]);
  });

  test("unmount invalidates pending work and revokes a later successful URL", async () => {
    const harness = createHarness();
    const pending = deferred<LoadedImage>();
    harness.loads.set("first.png", pending);

    const run = harness.controller.processFile(imageFile("first.png"));
    harness.controller.dispose();
    pending.resolve(loaded("blob:first"));
    await run;

    expect(harness.revokeObjectUrl).toHaveBeenCalledWith("blob:first");
    expect(harness.onLoaded).not.toHaveBeenCalled();
    expect(harness.onError).not.toHaveBeenCalled();
    expect(harness.loadingChanges).toEqual([true]);
  });

  test("reactivates after a Strict Mode effect cleanup without reviving old work", async () => {
    const harness = createHarness();
    const oldPending = deferred<LoadedImage>();
    const currentPending = deferred<LoadedImage>();
    harness.loads.set("first.png", oldPending);
    harness.loads.set("second.png", currentPending);

    const oldRun = harness.controller.processFile(imageFile("first.png"));
    harness.controller.dispose();
    harness.controller.activate();
    const currentRun = harness.controller.processFile(imageFile("second.png"));

    oldPending.resolve(loaded("blob:first"));
    await oldRun;
    currentPending.resolve(loaded("blob:second"));
    await currentRun;

    expect(harness.revokeObjectUrl).toHaveBeenCalledWith("blob:first");
    expect(harness.onLoaded).toHaveBeenCalledTimes(1);
    expect(harness.onLoaded.mock.calls[0][0].name).toBe("second.png");
  });
});

function createHarness() {
  const loads = new Map<string, Deferred<LoadedImage>>();
  const onLoaded = vi.fn();
  const onError = vi.fn();
  const loadingChanges: boolean[] = [];
  const revokeObjectUrl = vi.fn();
  const options: UploadRequestControllerOptions = {
    validate: (file) =>
      file.type === "image/svg+xml" ? { ok: false, message: "invalid file" } : { ok: true },
    load: (file) => {
      const pending = loads.get(file.name);
      if (!pending) throw new Error(`Missing deferred load for ${file.name}`);
      return pending.promise;
    },
    onLoaded,
    onError,
    onLoadingChange: (isLoading) => loadingChanges.push(isLoading),
    revokeObjectUrl
  };

  return {
    controller: createUploadRequestController(options),
    loads,
    onLoaded,
    onError,
    loadingChanges,
    revokeObjectUrl
  };
}

function imageFile(name: string): File {
  return new File(["x"], name, { type: "image/png" });
}

function loaded(previewUrl: string): LoadedImage {
  return { image: {} as HTMLImageElement, previewUrl };
}

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, resolve, reject };
}
