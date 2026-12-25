import { DEFAULT_PREFERENCES, PDF_THEMES } from "@/constants/pipeline";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import {
  buildPreviewHtml,
  estimateMarkdownLayout,
  getPageSizeFactor,
  SAMPLE_ARABIC_MARKDOWN,
  SAMPLE_ENGLISH_MARKDOWN,
} from "@/lib/markdown-preview";

function makeOptions(overrides: Partial<MarkdownOptions> = {}): MarkdownOptions {
  return {
    ...DEFAULT_PREFERENCES.markdown,
    ...overrides,
  };
}

describe("getPageSizeFactor", () => {
  it("returns 1.0 for A5 and scales up for A4 and Letter", () => {
    expect(getPageSizeFactor("a5")).toBe(1.0);
    expect(getPageSizeFactor("a4")).toBeGreaterThan(1.0);
    expect(getPageSizeFactor("letter")).toBeGreaterThan(1.0);
  });
});

describe("estimateMarkdownLayout", () => {
  it("returns zeroed metrics for blank markdown", () => {
    expect(estimateMarkdownLayout("   \n\t ", makeOptions())).toEqual({
      pageCount: 0,
      frontMatterPages: 0,
      tocPages: [],
    });
  });

  it("counts cover and TOC pages in frontMatterPages and aligns TOC page numbers", () => {
    const withFrontMatter = estimateMarkdownLayout(
      SAMPLE_ARABIC_MARKDOWN,
      makeOptions({ includeCover: true, includeToc: true })
    );
    expect(withFrontMatter.frontMatterPages).toBe(2);
    expect(withFrontMatter.tocPages.length).toBeGreaterThanOrEqual(3);
    expect(withFrontMatter.pageCount).toBeGreaterThan(withFrontMatter.frontMatterPages);
    for (const p of withFrontMatter.tocPages) {
      expect(p).toBeGreaterThan(withFrontMatter.frontMatterPages);
      expect(p).toBeLessThanOrEqual(withFrontMatter.pageCount);
    }

    const withoutFrontMatter = estimateMarkdownLayout(
      SAMPLE_ENGLISH_MARKDOWN,
      makeOptions({ theme: "academic-clean", rtl: false, includeCover: false, includeToc: false })
    );
    expect(withoutFrontMatter.frontMatterPages).toBe(0);
    expect(withoutFrontMatter.pageCount).toBeGreaterThanOrEqual(1);
  });
});

describe("buildPreviewHtml", () => {
  it("renders Obsidian syntax, strips frontmatter/comments, and sets RTL/LTR direction", () => {
    const arHtml = buildPreviewHtml(
      SAMPLE_ARABIC_MARKDOWN,
      makeOptions({ theme: "arabic-book", rtl: true })
    );
    expect(arHtml).toContain('dir="rtl"');
    expect(arHtml).not.toContain("tags: [عربي, نحو, مراجعة]");
    expect(arHtml).not.toContain("تعليق أوبسيديان مخفي");
    expect(arHtml).toContain("<mark>المبتدأ</mark>");
    expect(arHtml).toContain("درس النواسخ");
    expect(arHtml).toContain("quran-callout");
    expect(arHtml).toContain("obsidian-callout");
    expect(arHtml).toContain("cover-card");
    expect(arHtml).toContain("toc-card");

    const enHtml = buildPreviewHtml(
      SAMPLE_ENGLISH_MARKDOWN,
      makeOptions({ theme: "academic-clean", rtl: false })
    );
    expect(enHtml).toContain('dir="ltr"');
    expect(enHtml).toContain("<mark>atomic</mark>");
    expect(enHtml).toContain("Related Note");
  });

  it("respects dropFirstH1 toggle", () => {
    const md = "# Cover Title\n\n## Section One\n\nBody text.";
    const dropped = buildPreviewHtml(md, makeOptions({ dropFirstH1: true }));
    const kept = buildPreviewHtml(md, makeOptions({ dropFirstH1: false }));
    expect(dropped).not.toContain(">Cover Title</h1>");
    expect(kept).toContain(">Cover Title</h1>");
  });

  it("renders custom cover images with fit mode and optional title overlay", () => {
    const fakeDataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const html = buildPreviewHtml(
      "## Chapter 1\n\nContent",
      makeOptions({
        title: "My Custom Book",
        includeCover: true,
        customCoverImage: fakeDataUrl,
        customCoverFit: "contain",
        customCoverOverlayText: true,
      })
    );
    expect(html).toContain("custom-cover-card");
    expect(html).toContain("fit-contain");
    expect(html).toContain("cover-overlay-card");
    expect(html).toContain("My Custom Book");
  });

  it("uses exactTocPages when provided and renders cleanly across all 15 themes", () => {
    const md = "## Alpha\n\nParagraph\n\n### Beta\n\nMore text";
    const html = buildPreviewHtml(
      md,
      makeOptions({ includeCover: true, includeToc: true }),
      [7, 9]
    );
    expect(html).toContain(">7<");
    expect(html).toContain(">9<");

    for (const theme of PDF_THEMES) {
      const rendered = buildPreviewHtml(md, makeOptions({ theme: theme.id, rtl: theme.isRtl }));
      expect(rendered).toContain("<!DOCTYPE html>");
      expect(rendered).toContain(theme.isRtl ? 'dir="rtl"' : 'dir="ltr"');
    }
  });
});
