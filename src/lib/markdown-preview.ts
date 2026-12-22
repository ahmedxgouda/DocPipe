import { marked } from "marked";
import { PDF_THEMES } from "@/constants/pipeline";
import type { ArabicPreviewPalette } from "@/interfaces/arabic-preview-palette";
import type { MarkdownLayoutMetrics } from "@/interfaces/markdown-layout-metrics";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import {
  buildIslamicCoverFrameSvg,
  buildIslamicDividerSvg,
} from "@/lib/islamic-cover-svg";
import type { PageMargins } from "@/types/page-margins";
import type { PageSize } from "@/types/page-size";
import type { PdfTheme } from "@/types/pdf-theme";

function isArabicBookTheme(theme: PdfTheme): boolean {
  return PDF_THEMES.find((t) => t.id === theme)?.isRtl ?? false;
}

export const SAMPLE_ARABIC_MARKDOWN = `---
title: قواعد النحو والتدبر
tags: [عربي, نحو, مراجعة]
---

# قواعد النحو والتدبر — ملخص دراسي

## الفصل الأول: أركان الجملة الاسمية

تتكون الجملة الاسمية من ركنين أساسيين هما ==المبتدأ== و==الخبر==، وكلاهما مرفوع في الأصل ما لم يدخل عليهما ناسخ. راجع أيضاً [[النواسخ|درس النواسخ]].

> [!quran] سورة الفاتحة (١–٣)
> بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
> الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ
> الرَّحْمَٰنِ الرَّحِيمِ

### أنواع الخبر الثلاثة

- **خبر مفرد:** ما ليس جملة ولا شبه جملة، مثل: ==العلمُ نورٌ==.
- **خبر جملة:** ينقسم إلى جملة اسمية وجملة فعلية، ويُشترط وجود رابط.
  - جملة فعلية: *الطالبُ يجتهدُ في دروسه*.
  - جملة اسمية: *الكتابُ فوائدُه عظيمةٌ*.
- **خبر شبه جملة:** جار ومجرور أو ظرف زمان/مكان.

> [!info] فائدة نحوية
> احرص على تقسيم كل قاعدة إلى بطاقة أنكي مستقلة؛ ويُستبعد ==فهرس المحتويات== والغلاف تلقائياً عند الإرسال إلى أنكي.

%% تعليق أوبسيديان مخفي لا يظهر في النسخة النهائية %%

---

## الفصل الثاني: النواسخ وأثرها الإعرابي

| الناسخ | عمله في المبتدأ | عمله في الخبر | مثال تطبيقي |
| --- | --- | --- | --- |
| **كان وأخواتها** | يرفع الاسم | ينصب الخبر | كان الجوُّ معتدلاً |
| **إنَّ وأخواتها** | ينصب الاسم | يرفع الخبر | إنَّ الصبرَ مفتاحُ الفرجِ |

> [!warning] تنبيه مهم
> لا تنسَ ضبط أواخر الكلمات بالحركات عند مراجعة البطاقات.

- [x] مراجعة أركان الجملة الاسمية
- [ ] حفظ شواهد النواسخ
`;

export const SAMPLE_ENGLISH_MARKDOWN = `---
title: Spaced Repetition Handbook
tags: [study, anki]
---

# Spaced Repetition & Active Recall

## Core Principles

Active recall forces retrieval from long-term memory, ==strengthening synaptic pathways== far more effectively than passive re-reading. See [[Memory Consolidation|Related Note]].

> [!tip] Card Design Rule
> Keep each flashcard ==atomic== — one clear concept per rendered page. Cover & Index pages are automatically excluded when pushing to Anki.

> "Simplicity is prerequisite for reliability." — Edsger W. Dijkstra

### Pipeline Architecture

- **Stage 1 — Markdown:** Full Obsidian support (\`==highlights==\`, callouts, wikilinks, tables, task lists).
- **Stage 2 — PDF:** Paginate with precision CSS \`@page\` rules, cover page & Table of Contents.
- **Stage 3 — Images:** Rasterize body pages at \`200–300 DPI\` in crisp \`PNG\` or compact \`WebP\`.
- **Stage 4 — Anki:** Push directly via AnkiConnect or bundle offline as \`.apkg\`.

| Setting | Recommended | Notes |
| --- | --- | --- |
| DPI | \`200 DPI\` | Sharp on Retina & mobile screens |
| Format | \`WebP\` / \`PNG\` | WebP cuts media size by ~65% |

> [!quran] سورة العلق (١–٢)
> اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ
> خَلَقَ الْإِنسَانَ مِنْ عَلَقٍ

\`\`\`rust
pub enum PipelineStage {
    Markdown,
    Pdf,
    Images,
    Anki,
}

pub fn describe_stage(stage: PipelineStage) -> &'static str {
    match stage {
        PipelineStage::Markdown => "Compile Obsidian Markdown + Index into print PDF",
        PipelineStage::Pdf => "Inspect pages and exclude Cover/Index front-matter",
        PipelineStage::Images => "Rasterize crisp PNG or WebP flashcard images",
        PipelineStage::Anki => "Push directly via AnkiConnect or export .apkg",
    }
}
\`\`\`
`;

const DEFAULT_CALLOUT_TITLES_AR: Record<string, string> = {
  info: "معلومة",
  note: "ملاحظة",
  tip: "إرشاد",
  hint: "تلميح",
  important: "مهم",
  warning: "تحذير",
  caution: "احتراز",
  attention: "انتباه",
  danger: "خطر",
  error: "خطأ",
  bug: "خلل",
  success: "نجاح",
  check: "صحيح",
  done: "تم",
  question: "سؤال",
  help: "مساعدة",
  faq: "أسئلة شائعة",
  quote: "اقتباس",
  cite: "اقتباس",
  example: "مثال",
  abstract: "ملخص",
  summary: "ملخص",
  tldr: "خلاصة",
};

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripFrontmatter(text: string): string {
  const cleaned = text.replace(/^\uFEFF/, "");
  const m = cleaned.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return m ? cleaned.slice(m[0].length) : cleaned;
}

function stripObsidianComments(text: string): string {
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      const t = line.trimStart();
      if (t.startsWith("```") || t.startsWith("~~~")) {
        inFence = !inFence;
        return line;
      }
      return inFence ? line : line.replace(/%%[^%]*%%/g, "");
    })
    .join("\n");
}

function formatInlineObsidian(escaped: string): string {
  return escaped
    .replace(/==(\S(?:.*?\S)?|\S)==/g, "<mark>$1</mark>")
    .replace(
      /\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g,
      (_, target: string, alias?: string) =>
        `<span class="wikilink">${(alias ?? target).trim()}</span>`
    )
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderWikiImagesInLine(text: string, isRtl: boolean): string {
  return text.replace(
    /!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g,
    (_, name: string, extra?: string) => {
      const label = isRtl ? "صورة أوبسيديان" : "Obsidian image";
      const sizeHint = extra?.trim() ? ` (${escapeHtml(extra.trim())})` : "";
      return `<span class="missing-image">${label}: ${escapeHtml(name.trim())}${sizeHint}</span>`;
    }
  );
}

function preprocessCallouts(text: string, isRtl: boolean): string {
  const lines = text.split("\n");
  const out: string[] = [];
  const calloutRe = /^>\s*\[!([a-zA-Z-]+)\]([+-]?)\s*(.*)$/;
  let i = 0;
  let inFence = false;

  while (i < lines.length) {
    const trimmed = lines[i].trimStart();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      out.push(lines[i]);
      i++;
      continue;
    }

    const match = !inFence ? lines[i].match(calloutRe) : null;
    if (match) {
      const ctype = match[1].toLowerCase();
      const header = match[3].trim();
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        const cleaned = lines[i].replace(/^\s*>\s?/, "");
        if (cleaned.trim()) {
          bodyLines.push(
            renderWikiImagesInLine(
              formatInlineObsidian(escapeHtml(cleaned)),
              isRtl
            )
          );
        }
        i++;
      }

      if (out.length && out[out.length - 1].trim() !== "") {
        out.push("");
      }

      const bodyHtml = bodyLines.join("<br/>");
      if (ctype === "quran") {
        out.push(
          `<div class="quran-callout"><div class="qc-header">${formatInlineObsidian(
            escapeHtml(header)
          )}</div><div class="qc-text">${bodyHtml}</div></div>`
        );
      } else {
        const cls = "oc-" + ctype.replace(/[^a-z0-9-]/g, "");
        const fallbackTitle = isRtl
          ? DEFAULT_CALLOUT_TITLES_AR[ctype] || ctype
          : ctype.charAt(0).toUpperCase() + ctype.slice(1);
        const title = header || fallbackTitle;
        out.push(
          `<div class="obsidian-callout ${cls}"><div class="oc-header">${formatInlineObsidian(
            escapeHtml(title)
          )}</div>${bodyHtml ? `<div class="oc-body">${bodyHtml}</div>` : ""}</div>`
        );
      }
      out.push("");
    } else {
      out.push(lines[i]);
      i++;
    }
  }
  return out.join("\n");
}

function preprocessInlineSyntax(text: string, isRtl: boolean): string {
  const lines = text.split("\n");
  let inFence = false;
  return lines
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;

      // Preserve inline code spans `...`
      const parts = line.split(/(`[^`]+`)/g);
      return parts
        .map((seg) => {
          if (seg.startsWith("`") && seg.endsWith("`")) return seg;
          let next = renderWikiImagesInLine(seg, isRtl);
          next = next.replace(/==(\S(?:.*?\S)?|\S)==/g, "<mark>$1</mark>");
          next = next.replace(
            /\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g,
            (_, target: string, alias?: string) =>
              `<span class="wikilink">${escapeHtml((alias ?? target).trim())}</span>`
          );
          return next;
        })
        .join("");
    })
    .join("\n");
}

export function getPageSizeFactor(pageSize: PageSize): number {
  switch (pageSize) {
    case "a4":
      return 1.24;
    case "letter":
      return 1.26;
    case "a5":
    default:
      return 1.0;
  }
}

function getPaperGeometry(pageSize: PageSize, margins: PageMargins) {
  // Visual proportions so switching A5 <-> A4 <-> Letter immediately updates the sheet geometry!
  const sheetWidth =
    pageSize === "a5" ? "400px" : pageSize === "a4" ? "560px" : "585px";
  const coverMinHeight =
    pageSize === "a5" ? "540px" : pageSize === "a4" ? "740px" : "710px";
  const pageMinHeight =
    pageSize === "a5" ? "460px" : pageSize === "a4" ? "640px" : "600px";

  const padMap: Record<PageMargins, string> = {
    compact: pageSize === "a5" ? "18px 20px" : "24px 28px",
    normal: pageSize === "a5" ? "28px 28px" : "40px 42px",
    wide: pageSize === "a5" ? "40px 38px" : "56px 58px",
  };

  return {
    sheetWidth,
    coverMinHeight,
    pageMinHeight,
    padding: padMap[margins],
    dimensionsLabel:
      pageSize === "a5"
        ? "A5 · 148×210mm"
        : pageSize === "a4"
          ? "A4 · 210×297mm"
          : "Letter · 216×279mm",
  };
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function estimateBodyLayoutFromHtml(
  bodyHtml: string,
  opts: MarkdownOptions,
  tocEntries: Array<{ level: number; id: string; text: string }>
): MarkdownLayoutMetrics {
  const isArabicBook = isArabicBookTheme(opts.theme);
  const userScale =
    Number.isFinite(opts.fontScale) && opts.fontScale > 0
      ? Math.min(2.0, Math.max(0.75, opts.fontScale))
      : 1.0;

  const baseCharsPerPage =
    opts.pageSize === "a5" ? 1150 : opts.pageSize === "a4" ? 2100 : 2050;
  const marginFactor =
    opts.theme === "compact-study-sheet"
      ? 1.25
      : opts.margins === "compact"
        ? 1.18
        : opts.margins === "wide"
          ? 0.8
          : 1.0;
  const densityFactor = opts.theme === "compact-study-sheet" ? 1.3 : 1.0;
  const charsPerPage = Math.max(
    320,
    (baseCharsPerPage * marginFactor * densityFactor) / (userScale * userScale)
  );

  const entriesPerTocPage = Math.max(
    10,
    Math.round((opts.pageSize === "a5" ? 18 : 26) / userScale)
  );
  const coverPages = opts.includeCover ? 1 : 0;
  const tocPageCount =
    opts.includeToc && tocEntries.length > 0
      ? Math.max(1, Math.ceil(tocEntries.length / entriesPerTocPage))
      : 0;
  const frontMatterPages = coverPages + tocPageCount;

  // Walk body HTML chunks split at <h2..h6 id="sec-..."> to estimate realistic page breaks
  const headingSplitRe = /<h([2-6])\s+id="sec-\d+">[\s\S]*?<\/h\1>/gi;
  let currentBodyPage = 1;
  let usedCharsOnPage = 0;
  let h2Seen = 0;
  let lastIndex = 0;
  const tocPages: number[] = [];

  const advanceChars = (htmlChunk: string) => {
    const textLen = stripHtmlToPlainText(htmlChunk).length;
    const blockWeight =
      (htmlChunk.match(/<(?:table|pre|blockquote)\b/gi)?.length ?? 0) * 260 +
      (htmlChunk.match(/<img\b/gi)?.length ?? 0) * 420 +
      (htmlChunk.match(/<(?:p|li|tr|div class="(?:quran|obsidian)-callout")/gi)
        ?.length ?? 0) *
        45;
    usedCharsOnPage += textLen + blockWeight;
    while (usedCharsOnPage > charsPerPage) {
      usedCharsOnPage -= charsPerPage;
      currentBodyPage += 1;
    }
  };

  let match: RegExpExecArray | null;
  while ((match = headingSplitRe.exec(bodyHtml)) !== null) {
    const before = bodyHtml.slice(lastIndex, match.index);
    advanceChars(before);

    const level = Number(match[1]);
    if (level === 2) {
      if (isArabicBook && h2Seen > 0 && usedCharsOnPage > 40) {
        currentBodyPage += 1;
        usedCharsOnPage = 0;
      }
      h2Seen += 1;
    }

    // Headings are sticky with following content; avoid placing at the very bottom
    if (usedCharsOnPage > charsPerPage * 0.88) {
      currentBodyPage += 1;
      usedCharsOnPage = 0;
    }

    tocPages.push(frontMatterPages + currentBodyPage);
    usedCharsOnPage += 90;
    lastIndex = match.index + match[0].length;
  }

  advanceChars(bodyHtml.slice(lastIndex));

  const pageCount = frontMatterPages + Math.max(1, currentBodyPage);
  return { pageCount, frontMatterPages, tocPages };
}

function parseMarkdownForPreview(markdown: string, opts: MarkdownOptions) {
  const isRtl = opts.rtl || isArabicBookTheme(opts.theme);

  const step0 = stripObsidianComments(stripFrontmatter(markdown));
  const step1 = preprocessCallouts(step0, isRtl);
  const step2 = preprocessInlineSyntax(step1, isRtl);

  let bodyHtml = marked.parse(step2, { gfm: true, breaks: false }) as string;

  let secCounter = 0;
  const tocEntries: Array<{ level: number; id: string; text: string }> = [];
  bodyHtml = bodyHtml.replace(
    /<(h[1-6])>([\s\S]*?)<\/\1>/gi,
    (_, tag: string, inner: string) => {
      secCounter += 1;
      const id = `sec-${secCounter}`;
      const level = Number(tag[1]);
      const plain = inner
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
      if (level >= 2) {
        tocEntries.push({ level, id, text: plain });
      }
      return `<${tag} id="${id}">${inner}</${tag}>`;
    }
  );

  if (opts.dropFirstH1) {
    bodyHtml = bodyHtml.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/i, "");
  }

  return { isRtl, bodyHtml, tocEntries };
}

/** Content-aware fallback estimator used in browser preview mode before Typst layout returns. */
export function estimateMarkdownLayout(
  markdown: string,
  opts: MarkdownOptions
): MarkdownLayoutMetrics {
  if (!markdown.trim()) {
    return { pageCount: 0, frontMatterPages: 0, tocPages: [] };
  }
  const { bodyHtml, tocEntries } = parseMarkdownForPreview(markdown, opts);
  return estimateBodyLayoutFromHtml(bodyHtml, opts, tocEntries);
}

function getCoverColorsForTheme(theme: PdfTheme): {
  coverBg: string;
  coverBorder: string;
} {
  const arabicPal = ARABIC_PREVIEW_PALETTES[theme];
  if (arabicPal) {
    return {
      coverBg: arabicPal.coverBg,
      coverBorder: arabicPal.coverBorder,
    };
  }
  switch (theme) {
    case "minimal-dark":
      return { coverBg: "#11141c", coverBorder: "#6366f1" };
    case "compact-study-sheet":
    case "academic-clean":
    default:
      return { coverBg: "#1e293b", coverBorder: "#818cf8" };
  }
}

export function buildPreviewHtml(
  markdown: string,
  opts: MarkdownOptions,
  exactTocPages?: number[],
  customCoverPreviewUrl?: string | null
): string {
  const { isRtl, bodyHtml, tocEntries } = parseMarkdownForPreview(markdown, opts);
  const dir = isRtl ? "rtl" : "ltr";
  const userScale =
    Number.isFinite(opts.fontScale) && opts.fontScale > 0 ? opts.fontScale : 1.0;
  const pageScale = getPageSizeFactor(opts.pageSize);
  const effScale = pageScale * userScale;
  const geom = getPaperGeometry(opts.pageSize, opts.margins);

  const fallbackTocPages =
    exactTocPages && exactTocPages.length === tocEntries.length
      ? exactTocPages
      : estimateBodyLayoutFromHtml(bodyHtml, opts, tocEntries).tocPages;

  const { coverBg, coverBorder } = getCoverColorsForTheme(opts.theme);
  const dividerSvg = buildIslamicDividerSvg(coverBorder);
  const descTrimmed = (opts.description || "").trim();
  const descHtml = descTrimmed
    ? `<div class="cover-description">${escapeHtml(descTrimmed)}</div>`
    : "";

  const resolvedCustomCover =
    customCoverPreviewUrl ||
    (opts.customCoverImage?.startsWith("data:image/")
      ? opts.customCoverImage
      : null);

  let coverHtml = "";
  if (opts.includeCover) {
    if (resolvedCustomCover) {
      const fitCls =
        opts.customCoverFit === "contain" ? "fit-contain" : "fit-cover";
      const overlayHtml = opts.customCoverOverlayText
        ? `<div class="cover-overlay-card">
            ${isRtl ? '<div class="cover-kicker">﷽</div>' : ""}
            <div class="cover-title">${escapeHtml(opts.title || "مذكرة دراسية")}</div>
            <div class="cover-divider-svg">${dividerSvg}</div>
            ${descHtml}
          </div>`
        : "";
      coverHtml = `<section class="preview-card cover-card custom-cover-card">
        <div class="anki-skip-pill">${isRtl ? "غلاف — مستبعد من أنكي" : "Cover · Excluded from Anki"}</div>
        <img class="custom-cover-img ${fitCls}" src="${resolvedCustomCover}" alt="${escapeHtml(opts.title || "Cover")}" />
        ${overlayHtml}
      </section>`;
    } else {
      const frameSvg = buildIslamicCoverFrameSvg(
        coverBg,
        coverBorder,
        opts.pageSize
      );
      coverHtml = `<section class="preview-card cover-card">
        <div class="anki-skip-pill">${isRtl ? "غلاف — مستبعد من أنكي" : "Cover · Excluded from Anki"}</div>
        <div class="cover-ornament-bg">${frameSvg}</div>
        <div class="cover-content">
          ${isRtl ? '<div class="cover-kicker">﷽</div>' : ""}
          <div class="cover-divider-svg">${dividerSvg}</div>
          <div class="cover-title">${escapeHtml(opts.title || "مذكرة دراسية")}</div>
          <div class="cover-divider-svg">${dividerSvg}</div>
          ${descHtml}
        </div>
      </section>`;
    }
  }

  const tocHtml =
    opts.includeToc && tocEntries.length > 0
      ? `<section class="preview-card toc-card">
          <div class="anki-skip-pill">${isRtl ? "فهرس — مستبعد من أنكي" : "Index · Excluded from Anki"}</div>
          <h2 class="toc-title">${isRtl ? "فهرس المحتويات" : "Table of Contents"}</h2>
          <ul class="toc-list">
            ${tocEntries
              .map((e, idx) => {
                const pageNum =
                  exactTocPages?.[idx] ?? fallbackTocPages[idx] ?? 1;
                return `<li class="toc-l${e.level}">
                    <a href="#${e.id}" class="toc-row">
                      <span class="toc-text">${escapeHtml(e.text)}</span>
                      <span class="toc-dots"></span>
                      <span class="toc-num">${pageNum}</span>
                    </a>
                  </li>`;
              })
              .join("")}
          </ul>
        </section>`
      : "";

  const px = (base: number) => `${(base * effScale).toFixed(1)}px`;
  const coverPx = (base: number) => `${(base * pageScale).toFixed(1)}px`;
  const themeCss = getPreviewThemeCss(opts.theme, dir, geom.padding, px);

  return `<!DOCTYPE html>
<html lang="${isRtl ? "ar" : "en"}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <link href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Amiri+Quran&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    html, body { margin: 0; padding: 16px 12px; min-height: 100%; }
    img { max-width: 100%; border-radius: 6px; display: block; margin: 10px auto; }
    .preview-stack { display: flex; flex-direction: column; align-items: center; gap: 20px; width: 100%; }
    .preview-card { position: relative; width: 100%; max-width: ${geom.sheetWidth}; border-radius: 10px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.26); transition: max-width 180ms ease; }
    .anki-skip-pill { position: absolute; top: 10px; inset-inline-end: 10px; z-index: 5; font-family: "Inter", "Amiri", sans-serif; font-size: 10px; font-weight: 600; padding: 3px 8px; border-radius: 999px; background: rgba(245,158,11,0.18); color: #f59e0b; border: 1px solid rgba(245,158,11,0.45); backdrop-filter: blur(6px); }
    .cover-card { position: relative; aspect-ratio: ${opts.pageSize === "letter" ? "215.9 / 279.4" : "148 / 210"}; min-height: ${geom.coverMinHeight}; display: flex; align-items: center; justify-content: center; padding: 0; }
    .cover-ornament-bg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .cover-ornament-bg svg { width: 100%; height: 100%; display: block; }
    .custom-cover-img { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: 0; display: block; }
    .custom-cover-img.fit-cover { object-fit: cover; }
    .custom-cover-img.fit-contain { object-fit: contain; }
    .cover-overlay-card { position: relative; z-index: 2; width: 78%; padding: 24px 22px; border-radius: 10px; border: 1.5px solid currentColor; background: ${coverBg}d9; backdrop-filter: blur(4px); display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
    .cover-content { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 11px; width: 72%; text-align: center; }
    .cover-kicker { font-family: "Amiri Quran", "Amiri", serif; font-size: ${coverPx(22)}; line-height: 1.45; }
    .cover-title { font-family: ${isRtl ? '"Amiri", serif' : '"Inter", "Amiri", sans-serif'}; font-size: ${coverPx(30)}; font-weight: 700; line-height: 1.48; max-width: 100%; overflow-wrap: break-word; }
    .cover-divider-svg { width: 82%; max-width: 240px; }
    .cover-divider-svg svg { width: 100%; height: auto; display: block; }
    .cover-description { font-family: ${isRtl ? '"Amiri", serif' : '"Inter", "Amiri", sans-serif'}; font-size: ${coverPx(14)}; opacity: 0.94; line-height: 1.8; max-width: 94%; overflow-wrap: break-word; }
    .toc-card { padding: ${geom.padding}; min-height: 240px; }
    .page-sheet { min-height: ${geom.pageMinHeight}; }
    .toc-title { font-family: ${isRtl ? '"Amiri", serif' : '"Inter", "Amiri", sans-serif'}; font-size: ${px(19.5)}; font-weight: 700; text-align: center; margin: 0 0 14px; padding-bottom: 8px; border-bottom: 2px solid; }
    .toc-list { list-style: none; margin: 0; padding: 0; }
    .toc-list li { margin: 6px 0; }
    .toc-row { display: flex; align-items: baseline; gap: 8px; text-decoration: none; color: inherit; }
    .toc-dots { flex: 1; border-bottom: 1px dotted currentColor; opacity: 0.45; }
    .toc-num { font-family: "JetBrains Mono", monospace; font-size: ${px(11.5)}; font-weight: 600; }
    .toc-l2 { font-size: ${px(13.5)}; font-weight: 700; }
    .toc-l3 { font-size: ${px(12.5)}; padding-inline-start: 16px; }
    .toc-l4 { font-size: ${px(12)}; padding-inline-start: 30px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; font-size: 11px; opacity: 0.72; padding-bottom: 10px; margin-bottom: 14px; border-bottom: 1px dashed currentColor; }
    .missing-image { display: block; text-align: center; font-size: 12px; padding: 8px 12px; border-radius: 6px; border: 1px dashed #c98080; color: #c96060; background: rgba(201,128,128,0.08); margin: 8px 0; }
    pre { display: block; clear: both; width: 100%; max-width: 100%; white-space: pre-wrap; word-break: break-word; overflow-wrap: anywhere; margin: 14px 0; line-height: 1.5; direction: ltr; text-align: left; }
    pre code { display: block; background: transparent !important; padding: 0 !important; white-space: pre-wrap; word-break: break-word; }
    blockquote { display: block; clear: both; margin: 14px 0; }
    blockquote p { margin: 4px 0; }
    p, li, td, th { overflow-wrap: break-word; word-wrap: break-word; }
    ${themeCss}
  </style>
</head>
<body>
  <div class="preview-stack">
    ${coverHtml}
    ${tocHtml}
    <article class="preview-card page-sheet">
      <div class="page-header">
        <span>${escapeHtml(opts.title || "Document")}</span>
        <span style="font-family: 'JetBrains Mono', monospace;">${geom.dimensionsLabel} · ${Math.round(effScale * 100)}%</span>
      </div>
      ${bodyHtml}
    </article>
  </div>
</body>
</html>`;
}

const ARABIC_PREVIEW_PALETTES: Partial<Record<PdfTheme, ArabicPreviewPalette>> = {
  "arabic-book": {
    canvasBg: "#dad7ce",
    paperBg: "#ffffff",
    textCol: "#1c1c1c",
    headingCol: "#123a2c",
    subheadingCol: "#1d4a3a",
    accent: "#d4af37",
    muted: "#a07d35",
    coverBg: "#123a2c",
    coverBorder: "#d4af37",
    coverTitle: "#f0cf6e",
    coverDesc: "#f6efd9",
    markBg: "#f4e29a",
    markFg: "#1c1c1c",
    strongCol: "#123a2c",
    listGuide: "#e2d5b5",
    quoteBg: "#f7f1e1",
    quoteText: "#333333",
    tableHdrBg: "#fbf6e6",
    tableBorder: "#e2d5b5",
    codeBg: "#f8f5ec",
    codeBorder: "#e2d5b5",
    codeFg: "#1c1c1c",
    inlineCodeBg: "#f3efe4",
    inlineCodeFg: "#123a2c",
    quranBg: "#fbf6e6",
    quranBorder: "#d4af37",
    quranHdr: "#123a2c",
    quranText: "#262626",
    isDark: false,
  },
  "arabic-book-dark": {
    canvasBg: "#090b0f",
    paperBg: "#0f1115",
    paperBorder: "#262b36",
    textCol: "#eae6dc",
    headingCol: "#6ee7b7",
    subheadingCol: "#a7f3d0",
    accent: "#d4af37",
    muted: "#d4af37",
    coverBg: "#0b1a14",
    coverBorder: "#d4af37",
    coverTitle: "#f5d77f",
    coverDesc: "#eae6dc",
    markBg: "#5a4612",
    markFg: "#fef3c7",
    strongCol: "#fef3c7",
    listGuide: "#323c3a",
    quoteBg: "#161b22",
    quoteText: "#d6d3cb",
    tableHdrBg: "#161920",
    tableBorder: "#262b36",
    codeBg: "#161920",
    codeBorder: "#262b36",
    codeFg: "#e2e8f0",
    inlineCodeBg: "#1c2029",
    inlineCodeFg: "#818cf8",
    quranBg: "#151e1a",
    quranBorder: "#d4af37",
    quranHdr: "#d4af37",
    quranText: "#f8f5ec",
    isDark: true,
  },
  "arabic-parchment": {
    canvasBg: "#d8cfbd",
    paperBg: "#fbf7ee",
    textCol: "#2b2118",
    headingCol: "#5c3a21",
    subheadingCol: "#7a4e2d",
    accent: "#b8860b",
    muted: "#8c6d3f",
    coverBg: "#3b2314",
    coverBorder: "#d4a84f",
    coverTitle: "#f3d58d",
    coverDesc: "#f5ebda",
    markBg: "#f0dfa8",
    markFg: "#2b2118",
    strongCol: "#4a2e19",
    listGuide: "#dccaa6",
    quoteBg: "#f4ebd8",
    quoteText: "#3a2a1d",
    tableHdrBg: "#f3e8d0",
    tableBorder: "#dccaa6",
    codeBg: "#f3ecdc",
    codeBorder: "#dfd1b4",
    codeFg: "#4a2e19",
    inlineCodeBg: "#efe6d2",
    inlineCodeFg: "#5c3a21",
    quranBg: "#f6edd9",
    quranBorder: "#b8860b",
    quranHdr: "#5c3a21",
    quranText: "#2b2118",
    isDark: false,
  },
  "arabic-andalus": {
    canvasBg: "#d3dae6",
    paperBg: "#ffffff",
    textCol: "#1e2430",
    headingCol: "#1b365d",
    subheadingCol: "#2b4c7e",
    accent: "#c89b3c",
    muted: "#6d7b92",
    coverBg: "#13294b",
    coverBorder: "#d4af37",
    coverTitle: "#f2cf7e",
    coverDesc: "#e8eef7",
    markBg: "#f6e5ad",
    markFg: "#1e2430",
    strongCol: "#13294b",
    listGuide: "#cfd9e8",
    quoteBg: "#f3f6fb",
    quoteText: "#24344d",
    tableHdrBg: "#eef3fa",
    tableBorder: "#cfd9e8",
    codeBg: "#f4f6fa",
    codeBorder: "#d5deec",
    codeFg: "#1b365d",
    inlineCodeBg: "#edf2f9",
    inlineCodeFg: "#1b365d",
    quranBg: "#fbf7ec",
    quranBorder: "#c89b3c",
    quranHdr: "#1b365d",
    quranText: "#1e2430",
    isDark: false,
  },
  "arabic-crimson": {
    canvasBg: "#dfd2d0",
    paperBg: "#fffdf9",
    textCol: "#261c1e",
    headingCol: "#6b1d2f",
    subheadingCol: "#88293d",
    accent: "#c99738",
    muted: "#8f6a56",
    coverBg: "#4a1220",
    coverBorder: "#d4a84f",
    coverTitle: "#f5d98e",
    coverDesc: "#f7ece9",
    markBg: "#f7e3b2",
    markFg: "#261c1e",
    strongCol: "#571625",
    listGuide: "#e4cdc7",
    quoteBg: "#faf2f0",
    quoteText: "#3a252a",
    tableHdrBg: "#f9efec",
    tableBorder: "#e5cfc9",
    codeBg: "#faf4f2",
    codeBorder: "#e6d2ce",
    codeFg: "#6b1d2f",
    inlineCodeBg: "#f6eae7",
    inlineCodeFg: "#6b1d2f",
    quranBg: "#fcf6e8",
    quranBorder: "#c99738",
    quranHdr: "#6b1d2f",
    quranText: "#261c1e",
    isDark: false,
  },
  "arabic-midnight": {
    canvasBg: "#070b14",
    paperBg: "#0c1220",
    paperBorder: "#23314d",
    textCol: "#e6ecf5",
    headingCol: "#7dd3fc",
    subheadingCol: "#bae6fd",
    accent: "#e0b354",
    muted: "#d4b26a",
    coverBg: "#091022",
    coverBorder: "#e0b354",
    coverTitle: "#f7d98c",
    coverDesc: "#e2eaf6",
    markBg: "#4a3b16",
    markFg: "#fef3c7",
    strongCol: "#fef3c7",
    listGuide: "#263552",
    quoteBg: "#131c2e",
    quoteText: "#d5dfef",
    tableHdrBg: "#131c2e",
    tableBorder: "#23314d",
    codeBg: "#131c2e",
    codeBorder: "#23314d",
    codeFg: "#e2e8f0",
    inlineCodeBg: "#182338",
    inlineCodeFg: "#7dd3fc",
    quranBg: "#121c2a",
    quranBorder: "#e0b354",
    quranHdr: "#e0b354",
    quranText: "#f8f4e8",
    isDark: true,
  },
  "arabic-olive-dark": {
    canvasBg: "#0c0e0a",
    paperBg: "#141612",
    paperBorder: "#2e3529",
    textCol: "#ebe6da",
    headingCol: "#a3c987",
    subheadingCol: "#c5dfa8",
    accent: "#d4a84f",
    muted: "#c9a86a",
    coverBg: "#1b2217",
    coverBorder: "#d4a84f",
    coverTitle: "#f0cf7b",
    coverDesc: "#ebe6da",
    markBg: "#4c3e18",
    markFg: "#fef3c7",
    strongCol: "#f5e3b3",
    listGuide: "#333c2e",
    quoteBg: "#1b2018",
    quoteText: "#ddd8cc",
    tableHdrBg: "#1c2019",
    tableBorder: "#2e3529",
    codeBg: "#1c2019",
    codeBorder: "#2e3529",
    codeFg: "#e6e1d5",
    inlineCodeBg: "#23291f",
    inlineCodeFg: "#a3c987",
    quranBg: "#1a2117",
    quranBorder: "#d4a84f",
    quranHdr: "#d4a84f",
    quranText: "#f6f1e4",
    isDark: true,
  },
};

function buildArabicPreviewCss(
  pal: ArabicPreviewPalette,
  dir: string,
  padding: string,
  px: (base: number) => string
): string {
  const cardBorder = pal.paperBorder ? `border: 1px solid ${pal.paperBorder};` : "";
  const tocText = pal.isDark ? pal.textCol : pal.headingCol;
  const ocCss = pal.isDark
    ? `
        .obsidian-callout { margin: 14px 0; padding: 10px 14px; border-radius: 8px; border-right: 3px solid #6366f1; background: ${pal.codeBg}; }
        .oc-header { font-family: "Amiri", serif; font-size: ${px(13.5)}; font-weight: 700; color: #818cf8; margin-bottom: 4px; }
        .oc-info, .oc-note { border-right-color: #38bdf8; }
        .oc-info .oc-header, .oc-note .oc-header { color: #38bdf8; }
        .oc-tip, .oc-hint, .oc-important { border-right-color: #10b981; }
        .oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header { color: #34d399; }
        .oc-warning, .oc-caution { background: #1e1910; border-right-color: #f59e0b; }
        .oc-warning .oc-header { color: #fbbf24; }
        .oc-danger, .oc-error { background: #211316; border-right-color: #ef4444; }
        .oc-danger .oc-header { color: #f87171; }
      `
    : `
        .obsidian-callout { margin: 14px 0; padding: 10px 14px; border-radius: 6px; border-right: 3px solid #4a7c59; background: #f5f4ec; }
        .oc-header { font-family: "Amiri", serif; font-size: ${px(13.5)}; font-weight: 700; color: #2c5a41; margin-bottom: 4px; }
        .oc-info, .oc-note { border-right-color: #1d5c8a; background: #eff6ff; }
        .oc-info .oc-header, .oc-note .oc-header { color: #1d5c8a; }
        .oc-tip, .oc-hint, .oc-important { border-right-color: #0e7a5f; background: #ecfdf5; }
        .oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header { color: #0e7a5f; }
        .oc-warning, .oc-caution { background: #faf5e8; border-right-color: #b07d2b; }
        .oc-warning .oc-header { color: #8a6d2f; }
        .oc-danger, .oc-error { background: #fbf2f2; border-right-color: #a04040; }
        .oc-danger .oc-header { color: #a04040; }
      `;

  return `
    body { background: ${pal.canvasBg}; color: ${pal.textCol}; font-family: "Amiri", serif; font-size: ${px(15.2)}; line-height: 1.92; direction: ${dir}; text-align: justify; }
    .cover-card { background: ${pal.coverBg}; color: ${pal.coverBorder}; }
    .cover-title { color: ${pal.coverTitle}; }
    .cover-description { color: ${pal.coverDesc}; }
    .toc-card, .page-sheet { background: ${pal.paperBg}; color: ${pal.textCol}; ${cardBorder} }
    .toc-title { color: ${pal.headingCol}; border-bottom-color: ${pal.accent}; }
    .toc-text { color: ${tocText}; }
    .toc-num { color: ${pal.muted}; }
    .page-sheet { padding: ${padding}; }
    .page-header { color: ${pal.muted}; ${pal.paperBorder ? `border-bottom-color: ${pal.paperBorder};` : ""} }
    h1, h2, h3, h4, h5, h6 { font-family: "Amiri", serif; color: ${pal.headingCol}; font-weight: 700; line-height: 1.55; }
    h1 { font-size: ${px(22)}; border-bottom: 2px solid ${pal.accent}; padding-bottom: 8px; margin: 0 0 14px; }
    h2 { font-size: ${px(19)}; border-bottom: 1.5px solid ${pal.accent}; padding-bottom: 6px; margin: 18px 0 10px; }
    h3 { font-size: ${px(16)}; color: ${pal.subheadingCol}; border-right: 3px solid ${pal.accent}; padding-right: 10px; margin: 16px 0 8px; }
    h4 { font-size: ${px(14.5)}; color: ${pal.subheadingCol}; margin: 14px 0 6px; }
    h5 { font-size: ${px(13.8)}; color: ${pal.subheadingCol}; margin: 12px 0 6px; }
    h6 { font-size: ${px(13)}; color: ${pal.subheadingCol}; margin: 10px 0 5px; }
    strong { color: ${pal.strongCol}; }
    mark { background: ${pal.markBg}; color: ${pal.markFg}; padding: 0 4px; border-radius: 3px; }
    .wikilink { color: ${pal.isDark ? pal.accent : pal.headingCol}; border-bottom: 1px dashed ${pal.accent}; }
    .page-sheet ul, .page-sheet ol { padding-right: 18px; padding-left: 0; margin: 12px 0; }
    .page-sheet li { margin: 9px 0; }
    .page-sheet li > ul { border-right: 1px solid ${pal.listGuide}; padding-right: 13px; padding-left: 0; margin: 7px 0; }
    .page-sheet li > ol { border-right: 1px solid ${pal.listGuide}; padding-right: 20px; padding-left: 0; margin: 7px 0; }
    blockquote { padding: 10px 16px; border-right: 3px solid ${pal.accent}; background: ${pal.quoteBg}; color: ${pal.quoteText}; border-radius: ${pal.isDark ? "6px" : "4px"}; }
    hr { border: none; height: 1px; background: ${pal.accent}; ${pal.isDark ? "opacity: 0.6;" : ""} margin: 18px 28%; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: ${px(13.5)}; }
    th, td { border: 1px solid ${pal.tableBorder}; padding: 7px 10px; text-align: right; }
    th { background: ${pal.tableHdrBg}; color: ${pal.headingCol}; font-family: "Amiri", serif; }
    code { font-family: "JetBrains Mono", monospace; font-size: ${px(12)}; background: ${pal.inlineCodeBg}; color: ${pal.inlineCodeFg}; padding: 1px 4px; border-radius: 4px; }
    pre { background: ${pal.codeBg}; border: 1px solid ${pal.codeBorder}; border-radius: 6px; padding: 12px; font-size: ${px(12)}; color: ${pal.codeFg}; }
    .quran-callout { margin: 16px 0; background: ${pal.quranBg}; border: 1px solid ${pal.tableBorder}; border-right: 4px solid ${pal.quranBorder}; border-radius: ${pal.isDark ? "8px" : "6px"}; padding: 14px 18px; text-align: center; }
    .qc-header { font-family: "Amiri", serif; font-size: ${px(13.5)}; color: ${pal.quranHdr}; font-weight: 700; margin-bottom: 6px; }
    .qc-text { font-family: "Amiri Quran", "Amiri", serif; font-size: ${px(18.5)}; color: ${pal.quranText}; line-height: 2.2; }
    ${ocCss}
  `;
}

function getPreviewThemeCss(
  theme: PdfTheme,
  dir: string,
  padding: string,
  px: (base: number) => string
): string {
  const arabicPalette = ARABIC_PREVIEW_PALETTES[theme];
  if (arabicPalette) {
    return buildArabicPreviewCss(arabicPalette, dir, padding, px);
  }

  switch (theme) {
    case "minimal-dark":
      return `
        body { background: #090b0f; color: #e2e8f0; font-family: "Inter", sans-serif; font-size: ${px(13.5)}; line-height: 1.7; direction: ${dir}; }
        .cover-card { background: #11141c; color: #6366f1; }
        .cover-title { color: #eef2ff; }
        .cover-description { color: #cbd5e1; }
        .toc-card, .page-sheet { background: #0f1115; color: #e2e8f0; border: 1px solid #262b36; }
        .toc-title { color: #c7d2fe; border-bottom-color: #6366f1; }
        .toc-num { color: #818cf8; }
        .page-sheet { padding: ${padding}; }
        .page-header { color: #818cf8; border-bottom-color: #262b36; }
        h1 { font-size: ${px(20)}; color: #f8fafc; border-bottom: 2px solid #6366f1; padding-bottom: 8px; margin: 0 0 14px; }
        h2 { font-size: ${px(16.5)}; color: #c7d2fe; border-bottom: 1px solid #262b36; padding-bottom: 5px; margin: 18px 0 8px; }
        h3 { font-size: ${px(14)}; color: #e2e8f0; margin: 14px 0 6px; }
        h4, h5, h6 { color: #e2e8f0; font-weight: 600; margin: 12px 0 5px; }
        h4 { font-size: ${px(13)}; }
        h5 { font-size: ${px(12.2)}; }
        h6 { font-size: ${px(11.6)}; }
        .page-sheet ul, .page-sheet ol { padding-inline-start: 18px; margin: 12px 0; }
        .page-sheet li { margin: 8px 0; }
        .page-sheet li > ul { padding-inline-start: 13px; margin: 6px 0; border-inline-start: 1px solid #2e3545; }
        .page-sheet li > ol { padding-inline-start: 20px; margin: 6px 0; border-inline-start: 1px solid #2e3545; }
        mark { background: #4c3b11; color: #fef3c7; padding: 1px 4px; border-radius: 3px; }
        .wikilink { color: #818cf8; border-bottom: 1px dashed #6366f1; }
        code { font-family: "JetBrains Mono", monospace; font-size: ${px(11.5)}; background: #1c2029; color: #818cf8; padding: 2px 5px; border-radius: 4px; }
        pre { background: #161920; border: 1px solid #262b36; border-radius: 8px; padding: 12px; font-size: ${px(11.5)}; color: #e2e8f0; }
        blockquote { padding: 10px 14px; border-inline-start: 3px solid #6366f1; background: #161920; border-radius: 6px; color: #cbd5e1; }
        table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: ${px(12.5)}; }
        th, td { border: 1px solid #262b36; padding: 7px 10px; text-align: start; }
        th { background: #161920; color: #f8fafc; }
        .obsidian-callout { margin: 12px 0; padding: 10px 14px; border-radius: 8px; border-inline-start: 3px solid #6366f1; background: #161920; }
        .oc-header { font-weight: 600; font-size: ${px(12)}; color: #818cf8; margin-bottom: 4px; }
        .oc-tip, .oc-hint { border-inline-start-color: #10b981; }
        .oc-tip .oc-header { color: #34d399; }
        .quran-callout { margin: 14px 0; background: #151e1a; border: 1px solid #354b40; border-right: 4px solid #d4af37; border-radius: 8px; padding: 12px 16px; text-align: center; }
        .qc-header { color: #d4af37; font-weight: 700; font-size: ${px(12)}; margin-bottom: 4px; }
        .qc-text { font-family: "Amiri", serif; font-size: ${px(17)}; color: #f8f5ec; direction: rtl; }
      `;
    case "compact-study-sheet":
      return `
        body { background: #d4d8e0; color: #111827; font-family: "Inter", sans-serif; font-size: ${px(12)}; line-height: 1.48; direction: ${dir}; }
        .cover-card { background: #1e293b; color: #818cf8; }
        .cover-title { color: #f8fafc; }
        .cover-description { color: #cbd5e1; }
        .toc-card, .page-sheet { background: #ffffff; color: #111827; }
        .toc-title { color: #312e81; border-bottom-color: #4f46e5; }
        .toc-num { color: #4f46e5; }
        .page-sheet { padding: ${padding}; }
        .page-header { color: #4f46e5; font-weight: 600; }
        h1 { font-size: ${px(16.5)}; border-bottom: 1.5px solid #4f46e5; padding-bottom: 4px; margin: 0 0 10px; }
        h2 { font-size: ${px(13.5)}; color: #312e81; background: #eef2ff; padding: 4px 8px; border-radius: 4px; margin: 12px 0 6px; }
        h3 { font-size: ${px(12.5)}; color: #1f2937; margin: 10px 0 4px; }
        h4, h5, h6 { color: #1f2937; font-weight: 600; margin: 8px 0 4px; }
        h4 { font-size: ${px(11.8)}; }
        h5 { font-size: ${px(11.2)}; }
        h6 { font-size: ${px(10.8)}; }
        .page-sheet ul, .page-sheet ol { padding-inline-start: 16px; margin: 10px 0; }
        .page-sheet li { margin: 6px 0; }
        .page-sheet li > ul { padding-inline-start: 12px; margin: 5px 0; border-inline-start: 1px solid #cbd5e1; }
        .page-sheet li > ol { padding-inline-start: 18px; margin: 5px 0; border-inline-start: 1px solid #cbd5e1; }
        mark { background: #fef08a; padding: 0 3px; border-radius: 2px; }
        .wikilink { color: #4f46e5; border-bottom: 1px dashed #4f46e5; }
        code { font-family: "JetBrains Mono", monospace; font-size: ${px(10.8)}; background: #f3f4f6; padding: 1px 4px; border-radius: 3px; }
        pre { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 5px; padding: 10px; font-size: ${px(10.8)}; color: #111827; }
        blockquote { padding: 7px 12px; border-inline-start: 2.5px solid #4f46e5; background: #f8fafc; border-radius: 4px; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: ${px(11.2)}; }
        th, td { border: 1px solid #d1d5db; padding: 4px 7px; text-align: start; }
        th { background: #f3f4f6; }
        .obsidian-callout { margin: 8px 0; padding: 7px 10px; border-radius: 5px; border-inline-start: 3px solid #4f46e5; background: #eef2ff; }
        .oc-header { font-weight: 700; font-size: ${px(11)}; color: #3730a3; }
        .quran-callout { margin: 10px 0; background: #fbf6e6; border-right: 3px solid #d4af37; padding: 8px 12px; text-align: center; border-radius: 4px; }
        .qc-text { font-family: "Amiri", serif; font-size: ${px(16)}; direction: rtl; }
      `;
    case "academic-clean":
    default:
      return `
        body { background: #d4d8e0; color: #18181b; font-family: "Inter", sans-serif; font-size: ${px(13.5)}; line-height: 1.68; direction: ${dir}; }
        .cover-card { background: #1e293b; color: #818cf8; }
        .cover-title { color: #f8fafc; }
        .cover-description { color: #cbd5e1; }
        .toc-card, .page-sheet { background: #ffffff; color: #18181b; }
        .toc-title { color: #0f172a; border-bottom-color: #6366f1; }
        .toc-num { color: #6366f1; }
        .page-sheet { padding: ${padding}; }
        .page-header { color: #64748b; }
        h1 { font-size: ${px(20)}; color: #0f172a; border-bottom: 2px solid #6366f1; padding-bottom: 8px; margin: 0 0 14px; }
        h2 { font-size: ${px(16.5)}; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin: 18px 0 8px; }
        h3 { font-size: ${px(14)}; color: #334155; margin: 14px 0 6px; }
        h4, h5, h6 { color: #334155; font-weight: 600; margin: 12px 0 5px; }
        h4 { font-size: ${px(13)}; }
        h5 { font-size: ${px(12.2)}; }
        h6 { font-size: ${px(11.6)}; }
        .page-sheet ul, .page-sheet ol { padding-inline-start: 18px; margin: 12px 0; }
        .page-sheet li { margin: 8px 0; }
        .page-sheet li > ul { padding-inline-start: 13px; margin: 6px 0; border-inline-start: 1px solid #cbd5e1; }
        .page-sheet li > ol { padding-inline-start: 20px; margin: 6px 0; border-inline-start: 1px solid #cbd5e1; }
        mark { background: #fef08a; color: #18181b; padding: 1px 4px; border-radius: 3px; }
        .wikilink { color: #4f46e5; border-bottom: 1px dashed #6366f1; }
        code { font-family: "JetBrains Mono", monospace; font-size: ${px(11.5)}; background: #f1f5f9; color: #4338ca; padding: 2px 5px; border-radius: 4px; }
        pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: ${px(11.5)}; color: #0f172a; }
        blockquote { padding: 10px 14px; border-inline-start: 3px solid #6366f1; background: #f8fafc; border-radius: 4px; color: #334155; }
        table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: ${px(12.5)}; }
        th, td { border: 1px solid #e2e8f0; padding: 7px 10px; text-align: start; }
        th { background: #f1f5f9; font-weight: 600; }
        .obsidian-callout { margin: 12px 0; padding: 10px 14px; border-radius: 6px; border-inline-start: 3.5px solid #6366f1; background: #eef2ff; }
        .oc-header { font-weight: 650; font-size: ${px(12)}; color: #3730a3; margin-bottom: 4px; }
        .oc-tip { border-inline-start-color: #10b981; background: #ecfdf5; }
        .oc-tip .oc-header { color: #065f46; }
        .quran-callout { margin: 14px 0; background: #fbf6e6; border: 1px solid #dcc792; border-right: 4px solid #d4af37; border-radius: 6px; padding: 12px 16px; text-align: center; }
        .qc-header { color: #123a2c; font-weight: 700; font-size: ${px(12)}; margin-bottom: 4px; }
        .qc-text { font-family: "Amiri", serif; font-size: ${px(17)}; color: #262626; direction: rtl; }
      `;
  }
}
