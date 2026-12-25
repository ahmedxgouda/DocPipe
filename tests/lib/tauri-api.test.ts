import { DEFAULT_PREFERENCES } from "@/constants/pipeline";
import {
  cancelPipeline,
  checkMissingMarkdownImages,
  getAssetImageUrl,
  isPipelineCancelledError,
  loadUserPreferences,
  measureMarkdownLayout,
  PipelineCancelledError,
  saveUserPreferences,
} from "@/lib/tauri-api";

describe("PipelineCancelledError and isPipelineCancelledError", () => {
  it("detects PipelineCancelledError, AbortError DOMException, and matching strings", () => {
    expect(isPipelineCancelledError(new PipelineCancelledError())).toBe(true);
    expect(isPipelineCancelledError(new DOMException("Aborted", "AbortError"))).toBe(true);
    expect(isPipelineCancelledError("Pipeline cancelled by user")).toBe(true);
    expect(isPipelineCancelledError(new Error("Network failure"))).toBe(false);
    expect(isPipelineCancelledError(null)).toBe(false);
  });
});

describe("tauri-api browser preview fallbacks", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns fallbackDataUrl in browser mode or for data/blob URLs", () => {
    expect(getAssetImageUrl("/tmp/page.png", "data:image/png;base64,FALLBACK")).toBe(
      "data:image/png;base64,FALLBACK"
    );
    expect(getAssetImageUrl("data:image/png;base64,SRC", "data:image/png;base64,FALLBACK")).toBe(
      "data:image/png;base64,FALLBACK"
    );
  });

  it("resolves cancelPipeline and detects missing local markdown images in browser mode", async () => {
    await expect(cancelPipeline("run-1")).resolves.toBe(true);
    await expect(
      checkMissingMarkdownImages(
        "![[diagram.png|400]]\n![local](chart.webp)\n![remote](https://example.com/a.png)\n![inline](data:image/png;base64,AAA)",
        DEFAULT_PREFERENCES.markdown
      )
    ).resolves.toEqual(["diagram.png", "chart.webp"]);
    await expect(
      checkMissingMarkdownImages("![[diagram.png]]", {
        ...DEFAULT_PREFERENCES.markdown,
        imagesDir: "/custom/images",
      })
    ).resolves.toEqual([]);
  });

  it("loads defaults, saves and reloads merged preferences, and handles corrupted storage", async () => {
    const initial = await loadUserPreferences();
    expect(initial).toEqual(DEFAULT_PREFERENCES);

    const updated = {
      ...DEFAULT_PREFERENCES,
      themeMode: "light" as const,
      uiLocale: "ar" as const,
      markdown: {
        ...DEFAULT_PREFERENCES.markdown,
        title: "Custom Title",
      },
    };
    await saveUserPreferences(updated);

    const reloaded = await loadUserPreferences();
    expect(reloaded.themeMode).toBe("light");
    expect(reloaded.uiLocale).toBe("ar");
    expect(reloaded.markdown.title).toBe("Custom Title");

    localStorage.setItem("docpipe.preferences.v1", "{invalid-json");
    await expect(loadUserPreferences()).resolves.toEqual(DEFAULT_PREFERENCES);
  });

  it("measures markdown layout via client fallback in browser mode", async () => {
    const metrics = await measureMarkdownLayout(
      "## Heading\n\nParagraph content.",
      DEFAULT_PREFERENCES.markdown
    );
    expect(metrics.pageCount).toBeGreaterThanOrEqual(1);
    expect(metrics.tocPages.length).toBe(1);
  });
});
