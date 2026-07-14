import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TestRenderer from "react-test-renderer";
import { beforeEach, describe, expect, test, vi } from "vitest";
import * as previewModule from "../components/PatternPreview";
import { PatternCanvas } from "../components/PatternCanvas";
import type { BeadPattern } from "../types/pattern";
import { DEFAULT_GENERATOR_SETTINGS } from "../lib/settings/generatorPresets";

vi.mock("../components/PatternCanvas", () => ({ PatternCanvas: () => <canvas /> }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

beforeEach(() => suppressRendererDeprecation());

describe("PatternPreview tabs", () => {
  test("renders a native empty-state image action wired to the provided callback", async () => {
    const onSelectImage = vi.fn();
    let renderer!: TestRenderer.ReactTestRenderer;

    await act(async () => {
      renderer = TestRenderer.create(
        <previewModule.PatternPreview
          {...props(null)}
          pattern={null}
          fileName={null}
          onSelectImage={onSelectImage}
        />
      );
    });

    const button = renderer.root.findByType("button");
    expect(button.props.type).toBe("button");
    expect(button.children.join("")).toContain("选择图片");
    await act(async () => button.props.onClick());
    expect(onSelectImage).toHaveBeenCalledOnce();
  });

  test("shows stable pattern metadata beside the view tabs", () => {
    const markup = renderToStaticMarkup(<previewModule.PatternPreview {...props("blob:source")} />);

    expect(markup).toContain('class="pattern-meta"');
    expect(markup).toContain("1 x 1 · 0 色 · 1 x 1 板");
    expect(markup).toContain('class="canvas-status"');
  });

  test("includes the uploaded filename in responsive preview metadata", () => {
    const fileName = "a-very-long-uploaded-pattern-source-name.png";
    const markup = renderToStaticMarkup(
      <previewModule.PatternPreview {...props("blob:source")} fileName={fileName} />
    );

    expect(markup).toContain('class="pattern-file-name"');
    expect(markup).toContain(`title="${fileName}"`);
    expect(markup).toContain(fileName);
  });

  test("shows and clears a recoverable canvas render error", async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<previewModule.PatternPreview {...props(null)} />);
    });
    const patternCanvas = renderer.root.findByType(PatternCanvas);

    expect(typeof patternCanvas.props.onRenderError).toBe("function");
    await act(async () => patternCanvas.props.onRenderError("Canvas 分配失败，请减小图纸尺寸后重试。"));
    expect(renderer.root.findByProps({ role: "alert" }).children.join(""))
      .toContain("Canvas 分配失败");
    expect(statusText(renderer)).toContain("图纸渲染失败");
    expect(statusText(renderer)).not.toContain("所有修改已应用");

    await act(async () => renderer.update(
      <previewModule.PatternPreview {...props(null)} isGenerating />
    ));
    expect(statusText(renderer)).toContain("图纸渲染失败");
    expect(statusText(renderer)).not.toContain("正在自动更新");

    await act(async () => patternCanvas.props.onRenderError(null));
    expect(renderer.root.findAllByProps({ role: "alert" })).toHaveLength(0);
    expect(statusText(renderer)).toContain("正在自动更新");

    await act(async () => renderer.update(
      <previewModule.PatternPreview {...props(null)} />
    ));
    expect(statusText(renderer)).toContain("所有修改已应用");
  });

  test("keeps canvas errors inside the stable stage region", async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<previewModule.PatternPreview {...props(null)} />);
    });
    const patternCanvas = renderer.root.findByType(PatternCanvas);

    await act(async () => patternCanvas.props.onRenderError("render failed"));

    const stageRegion = renderer.root.findByProps({ className: "preview-stage-region" });
    const panel = renderer.root.findByProps({ role: "tabpanel" });
    expect(stageRegion.findByProps({ role: "alert" })).toBeDefined();
    expect(panel.parent).toBe(stageRegion);
  });

  test("preserves the stable stage region when source view omits editing tools", async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<previewModule.PatternPreview {...props("blob:source")} />);
    });
    const tabs = renderer.root.findAll((node) => node.props.role === "tab");

    await act(async () => tabs[0].props.onClick());

    const stageRegion = renderer.root.findByProps({ className: "preview-stage-region" });
    const panel = renderer.root.findByProps({ role: "tabpanel" });
    expect(renderer.root.findAllByProps({ className: "preview-tools" })).toHaveLength(0);
    expect(panel.parent).toBe(stageRegion);
  });

  test("selects enabled tab indices with wraparound and Home/End", () => {
    const enabled = [false, true, true];

    expect(previewModule.getNextEnabledTabIndex(1, "ArrowLeft", enabled)).toBe(2);
    expect(previewModule.getNextEnabledTabIndex(1, "ArrowRight", enabled)).toBe(2);
    expect(previewModule.getNextEnabledTabIndex(2, "ArrowRight", enabled)).toBe(1);
    expect(previewModule.getNextEnabledTabIndex(2, "Home", enabled)).toBe(1);
    expect(previewModule.getNextEnabledTabIndex(1, "End", enabled)).toBe(2);
    expect(previewModule.getNextEnabledTabIndex(1, "Enter", enabled)).toBeNull();
    expect(previewModule.getNextEnabledTabIndex(0, "ArrowRight", enabled)).toBe(1);
    expect(previewModule.getNextEnabledTabIndex(0, "ArrowLeft", enabled)).toBe(2);
  });

  test("renders stable tab and tabpanel relationships with roving focus", () => {
    const markup = renderToStaticMarkup(<previewModule.PatternPreview {...props(null)} />);

    expect(markup).toContain('id="pattern-view-source-tab"');
    expect(markup).toContain('id="pattern-view-overview-tab"');
    expect(markup).toContain('id="pattern-view-grid-tab"');
    expect((markup.match(/aria-controls="pattern-view-panel"/g) ?? [])).toHaveLength(3);
    expect((markup.match(/tabindex="0"/g) ?? [])).toHaveLength(1);
    expect((markup.match(/tabindex="-1"/g) ?? [])).toHaveLength(2);
    expect(markup).toMatch(/id="pattern-view-panel"[^>]*role="tabpanel"[^>]*aria-labelledby="pattern-view-overview-tab"/);
  });

  test("activates the next enabled tab and moves focus", async () => {
    const focus = [vi.fn(), vi.fn(), vi.fn()];
    let buttonIndex = 0;
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <previewModule.PatternPreview {...props(null)} />,
        { createNodeMock: (element) => element.type === "button" ? { focus: focus[buttonIndex++] } : {} }
      );
    });
    const tabs = renderer.root.findAll((node) => node.props.role === "tab");

    await act(async () => tabs[1].props.onKeyDown({ key: "ArrowLeft", preventDefault: vi.fn() }));

    expect(tabs[2].props["aria-selected"]).toBe(true);
    expect(focus[2]).toHaveBeenCalledOnce();
  });

  test("labels the panel from the active source tab", async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<previewModule.PatternPreview {...props("blob:source")} />);
    });
    const tabs = renderer.root.findAll((node) => node.props.role === "tab");

    await act(async () => tabs[0].props.onClick());

    expect(tabs[0].props.tabIndex).toBe(0);
    expect(renderer.root.findByProps({ role: "tabpanel" }).props["aria-labelledby"])
      .toBe("pattern-view-source-tab");
  });

  test("cycles all three enabled tabs and handles Home/End through rendered handlers", async () => {
    const focus = [vi.fn(), vi.fn(), vi.fn()];
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <previewModule.PatternPreview {...props("blob:source")} />,
        { createNodeMock: (element) => tabNodeMock((element.props as { id?: unknown }).id, focus) }
      );
    });
    const tabs = renderer.root.findAll((node) => node.props.role === "tab");

    await act(async () => tabs[1].props.onKeyDown(keyboard("ArrowRight")));
    expect(tabs[2].props["aria-selected"]).toBe(true);
    await act(async () => tabs[2].props.onKeyDown(keyboard("ArrowRight")));
    expect(tabs[0].props["aria-selected"]).toBe(true);
    await act(async () => tabs[0].props.onKeyDown(keyboard("ArrowLeft")));
    expect(tabs[2].props["aria-selected"]).toBe(true);
    await act(async () => tabs[2].props.onKeyDown(keyboard("Home")));
    expect(tabs[0].props["aria-selected"]).toBe(true);
    await act(async () => tabs[0].props.onKeyDown(keyboard("End")));
    expect(tabs[2].props["aria-selected"]).toBe(true);
    expect(focus[0]).toHaveBeenCalledTimes(2);
    expect(focus[2]).toHaveBeenCalledTimes(3);
  });

  test("reconciles source to overview and restores focus when previewUrl disappears", async () => {
    const focus = [vi.fn(), vi.fn(), vi.fn()];
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <previewModule.PatternPreview {...props("blob:source")} />,
        { createNodeMock: (element) => tabNodeMock((element.props as { id?: unknown }).id, focus) }
      );
    });
    let tabs = renderer.root.findAll((node) => node.props.role === "tab");
    await act(async () => tabs[0].props.onClick());

    await act(async () => renderer.update(<previewModule.PatternPreview {...props(null)} />));

    tabs = renderer.root.findAll((node) => node.props.role === "tab");
    expect(tabs[0].props.disabled).toBe(true);
    expect(tabs[1].props["aria-selected"]).toBe(true);
    expect(tabs[1].props.tabIndex).toBe(0);
    expect(focus[1]).toHaveBeenCalledOnce();
    expect(renderer.root.findByProps({ role: "tabpanel" }).props["aria-labelledby"])
      .toBe("pattern-view-overview-tab");
  });
});

function keyboard(key: string) {
  return { key, preventDefault: vi.fn() };
}

function tabNodeMock(id: unknown, focus: Array<ReturnType<typeof vi.fn>>) {
  const index = [
    "pattern-view-source-tab",
    "pattern-view-overview-tab",
    "pattern-view-grid-tab"
  ].indexOf(String(id));

  return index >= 0 ? { focus: focus[index] } : {};
}

function props(previewUrl: string | null) {
  return {
    pattern: pattern(), previewUrl, fileName: "source.png", isGenerating: false,
    settings: DEFAULT_GENERATOR_SETTINGS, activeTool: "paint" as const,
    brushColor: null, visibleColorId: null, canUndo: false, canRedo: false, canReset: false,
    onToolChange: vi.fn(), onMirror: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(),
    onReset: vi.fn(), onCellAction: vi.fn(), onStrokeEnd: vi.fn(),
    allocateStrokeGroupId: vi.fn(() => 1), onSelectImage: vi.fn()
  };
}

function pattern(): BeadPattern {
  return {
    width: 1, height: 1, cells: [], palette: [], colorCounts: {},
    canvasCells: 1, emptyCells: 0, totalBeads: 0,
    board: { width: 1, height: 1, columns: 1, rows: 1, total: 1 }
  };
}

function suppressRendererDeprecation(): void {
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (args[0] === "react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer") return;
    original(...args);
  });
}

function statusText(renderer: TestRenderer.ReactTestRenderer): string {
  return renderer.root
    .findByProps({ className: "canvas-status" })
    .findAllByType("span")
    .flatMap((node) => node.children)
    .join("");
}
