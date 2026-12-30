import { marked } from "marked";
import { PDF_THEMES } from "@/constants/pipeline";
import type { ArabicPreviewPalette } from "@/interfaces/arabic-preview-palette";
import type { LtrPreviewPalette } from "@/interfaces/ltr-preview-palette";
import type { MarkdownLayoutMetrics } from "@/interfaces/markdown-layout-metrics";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import { buildIslamicCoverFrameSvg, buildIslamicDividerSvg } from "@/lib/islamic-cover-svg";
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

function preserveMultiSpaces(text: string): string {
  return text.replace(/ {2,}/g, (match) => "\u00A0".repeat(match.length));
}

function formatCalloutLineWithBr(raw: string, isRtl: boolean): string {
  const parts = raw.split(/(`[^`]+`)/g);
  return parts
    .map((seg) => {
      if (seg.startsWith("`") && seg.endsWith("`")) {
        return `<code>${escapeHtml(seg.slice(1, -1))}</code>`;
      }
      return seg
        .split(/<br\s*\/?>/gi)
        .map((chunk) =>
          renderWikiImagesInLine(
            formatInlineObsidian(escapeHtml(preserveMultiSpaces(chunk))),
            isRtl
          )
        )
        .join("<br/>");
    })
    .join("");
}

function preserveBlockquoteLineBreaks(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let inFence = false;
  const quoteLineRe = /^(\s*(?:>\s?)+)(.*)$/;
  const blockStructureRe = /^(?:#{1,6}\s|[-*+]\s|\d+\.\s|\||(?:[-*_]\s*){3,}$)/;

  const preserveOutsideCode = (raw: string) =>
    raw
      .split(/(`[^`]+`)/g)
      .map((seg) => (seg.startsWith("`") && seg.endsWith("`") ? seg : preserveMultiSpaces(seg)))
      .join("");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    const match = line.match(quoteLineRe);
    if (!match) {
      out.push(line);
      continue;
    }

    const prefix = match[1];
    const content = match[2];
    const contentTrimmed = content.trim();
    if (!contentTrimmed) {
      out.push(line);
      continue;
    }

    const preservedContent = preserveOutsideCode(content);
    let nextContinuesQuote = false;
    if (i + 1 < lines.length) {
      const nextMatch = lines[i + 1].match(quoteLineRe);
      if (nextMatch) {
        const nextTrimmed = nextMatch[2].trim();
        const sameDepth =
          (prefix.match(/>/g) ?? []).length === (nextMatch[1].match(/>/g) ?? []).length;
        if (sameDepth && nextTrimmed !== "" && !blockStructureRe.test(nextTrimmed)) {
          nextContinuesQuote = true;
        }
      }
    }

    const alreadyEndsWithBreak = /<br\s*\/?>\s*$/i.test(content) || / {2}$/.test(content);
    if (nextContinuesQuote && !alreadyEndsWithBreak && !blockStructureRe.test(contentTrimmed)) {
      out.push(`${prefix}${preservedContent}  `);
    } else {
      out.push(`${prefix}${preservedContent}`);
    }
  }

  return out.join("\n");
}

function countOnlyBrTags(line: string): number {
  const matches = line.match(/<br\s*\/?>/gi);
  if (!matches || matches.length === 0) return 0;
  return line.replace(/<br\s*\/?>/gi, "").trim() === "" ? matches.length : 0;
}

function isolateStandaloneBrLines(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let inFence = false;
  const prefixRe = /^((?:\s*>\s?)*)/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    out.push(line);

    const prefix = line.match(prefixRe)?.[0] ?? "";
    const rest = line.slice(prefix.length);
    if (countOnlyBrTags(rest) > 0) {
      let prevIsBlank = i === 0;
      if (!prevIsBlank) {
        const prev = lines[i - 1];
        const prevPrefix = prev.match(prefixRe)?.[0] ?? "";
        prevIsBlank = prev.slice(prevPrefix.length).trim() === "";
      }
      if (prevIsBlank && i + 1 < lines.length) {
        const next = lines[i + 1];
        const nextPrefix = next.match(prefixRe)?.[0] ?? "";
        const quoteDepth = (s: string) => (s.match(/>/g) ?? []).length;
        if (
          quoteDepth(prefix) === quoteDepth(nextPrefix) &&
          next.slice(nextPrefix.length).trim() !== ""
        ) {
          out.push(prefix.trimEnd());
        }
      }
    }
  }

  return out.join("\n");
}

function renderWikiImagesInLine(text: string, isRtl: boolean): string {
  return text.replace(/!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g, (_, name: string, extra?: string) => {
    const label = isRtl ? "صورة أوبسيديان" : "Obsidian image";
    const sizeHint = extra?.trim() ? ` (${escapeHtml(extra.trim())})` : "";
    return `<span class="missing-image">${label}: ${escapeHtml(name.trim())}${sizeHint}</span>`;
  });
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
      const rawBodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        rawBodyLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }

      const firstNonEmpty = rawBodyLines.findIndex((l) => l.trim() !== "");
      let lastNonEmpty = -1;
      for (let j = rawBodyLines.length - 1; j >= 0; j--) {
        if (rawBodyLines[j].trim() !== "") {
          lastNonEmpty = j;
          break;
        }
      }

      const bodyLines: string[] = [];
      if (firstNonEmpty !== -1 && lastNonEmpty !== -1) {
        for (let j = firstNonEmpty; j <= lastNonEmpty; j++) {
          const line = rawBodyLines[j];
          const onlyBr = countOnlyBrTags(line);
          if (line.trim() === "") {
            bodyLines.push("");
          } else if (onlyBr > 0) {
            for (let k = 0; k < onlyBr; k++) {
              bodyLines.push("");
            }
          } else {
            bodyLines.push(formatCalloutLineWithBr(line, isRtl));
          }
        }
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
  const sheetWidth = pageSize === "a5" ? "400px" : pageSize === "a4" ? "560px" : "585px";
  const coverMinHeight = pageSize === "a5" ? "540px" : pageSize === "a4" ? "740px" : "710px";
  const pageMinHeight = pageSize === "a5" ? "460px" : pageSize === "a4" ? "640px" : "600px";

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

  const baseCharsPerPage = opts.pageSize === "a5" ? 1150 : opts.pageSize === "a4" ? 2100 : 2050;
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
      (htmlChunk.match(/<(?:p|li|tr|div class="(?:quran|obsidian)-callout")/gi)?.length ?? 0) * 45;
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

  const step0 = isolateStandaloneBrLines(stripObsidianComments(stripFrontmatter(markdown)));
  const step1 = preprocessCallouts(step0, isRtl);
  const step2 = preserveBlockquoteLineBreaks(preprocessInlineSyntax(step1, isRtl));

  let bodyHtml = marked.parse(step2, { gfm: true, breaks: false }) as string;

  let secCounter = 0;
  const tocEntries: Array<{ level: number; id: string; text: string }> = [];
  bodyHtml = bodyHtml.replace(/<(h[1-6])>([\s\S]*?)<\/\1>/gi, (_, tag: string, inner: string) => {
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
  });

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
  const ltrPal = LTR_PREVIEW_PALETTES[theme] ?? LTR_PREVIEW_PALETTES["academic-clean"]!;
  return {
    coverBg: ltrPal.coverBg,
    coverBorder: ltrPal.coverBorder,
  };
}

const PREVIEW_NAVIGATION_SCRIPT = `(function () {
  function slugify(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^\\p{L}\\p{N}\\s-]/gu, "")
      .replace(/\\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function findTarget(rawId) {
    if (!rawId) return null;
    var decoded = rawId;
    try {
      decoded = decodeURIComponent(rawId);
    } catch (_err) {
      decoded = rawId;
    }
    var direct = document.getElementById(decoded) || document.getElementById(rawId);
    if (direct) return direct;

    var wantSlug = slugify(decoded);
    if (!wantSlug) return null;
    var headings = document.querySelectorAll(
      ".page-sheet h1, .page-sheet h2, .page-sheet h3, .page-sheet h4, .page-sheet h5, .page-sheet h6"
    );
    for (var i = 0; i < headings.length; i++) {
      if (slugify(headings[i].textContent) === wantSlug) {
        return headings[i];
      }
    }
    return null;
  }

  function scrollToElement(target) {
    if (!target || typeof target.scrollIntoView !== "function") return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function getEventElement(event) {
    var target = event.target;
    if (target instanceof Element) return target;
    return target && target.parentElement ? target.parentElement : null;
  }

  document.addEventListener("click", function (event) {
    var el = getEventElement(event);
    if (!el) return;

    var tocBtn = el.closest("[data-toc-target]");
    if (tocBtn) {
      event.preventDefault();
      scrollToElement(findTarget(tocBtn.getAttribute("data-toc-target")));
      return;
    }

    var anchor = el.closest("a[href]");
    if (anchor) {
      event.preventDefault();
      var rawHref = (anchor.getAttribute("href") || "").trim();
      if (rawHref === "#") {
        if (typeof window.scrollTo === "function") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }
      if (rawHref.charAt(0) === "#") {
        scrollToElement(findTarget(rawHref.slice(1)));
      }
    }
  });

  document.addEventListener("auxclick", function (event) {
    var el = getEventElement(event);
    if (el && el.closest("a[href]")) {
      event.preventDefault();
    }
  });

  document.addEventListener("submit", function (event) {
    event.preventDefault();
  });
})();`;

export function buildPreviewHtml(
  markdown: string,
  opts: MarkdownOptions,
  exactTocPages?: number[],
  customCoverPreviewUrl?: string | null
): string {
  const { isRtl, bodyHtml, tocEntries } = parseMarkdownForPreview(markdown, opts);
  const dir = isRtl ? "rtl" : "ltr";
  const userScale = Number.isFinite(opts.fontScale) && opts.fontScale > 0 ? opts.fontScale : 1.0;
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
    (opts.customCoverImage?.startsWith("data:image/") ? opts.customCoverImage : null);

  const fallbackTitle = isRtl ? "مذكرة دراسية" : "Study Notes";
  let coverHtml = "";
  if (opts.includeCover) {
    if (resolvedCustomCover) {
      const fitCls = opts.customCoverFit === "contain" ? "fit-contain" : "fit-cover";
      const overlayHtml = opts.customCoverOverlayText
        ? `<div class="cover-overlay-card">
            ${isRtl ? '<div class="cover-kicker">﷽</div>' : ""}
            <div class="cover-title">${escapeHtml(opts.title || fallbackTitle)}</div>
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
      const frameSvg = buildIslamicCoverFrameSvg(coverBg, coverBorder, opts.pageSize);
      coverHtml = `<section class="preview-card cover-card">
        <div class="anki-skip-pill">${isRtl ? "غلاف — مستبعد من أنكي" : "Cover · Excluded from Anki"}</div>
        <div class="cover-ornament-bg">${frameSvg}</div>
        <div class="cover-content">
          ${isRtl ? '<div class="cover-kicker">﷽</div>' : ""}
          <div class="cover-divider-svg">${dividerSvg}</div>
          <div class="cover-title">${escapeHtml(opts.title || fallbackTitle)}</div>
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
                const pageNum = exactTocPages?.[idx] ?? fallbackTocPages[idx] ?? 1;
                return `<li class="toc-l${e.level}">
                    <button type="button" class="toc-btn" data-toc-target="${e.id}">
                      <span class="toc-row">
                        <span class="toc-text">${escapeHtml(e.text)}</span>
                        <span class="toc-dots"></span>
                        <span class="toc-num">${pageNum}</span>
                      </span>
                    </button>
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
    .toc-btn { appearance: none; display: block; width: 100%; margin: 0; padding: 2px 4px; border: 0; border-radius: 5px; background: transparent; font: inherit; color: inherit; text-align: start; cursor: pointer; transition: background-color 140ms ease; }
    .toc-btn:hover { background: rgba(128, 128, 128, 0.12); }
    .toc-btn:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
    .toc-row { display: flex; align-items: baseline; gap: 8px; width: 100%; text-decoration: none; color: inherit; }
    .toc-dots { flex: 1; border-bottom: 1px dotted currentColor; opacity: 0.45; }
    .toc-num { font-family: "JetBrains Mono", monospace; font-size: ${px(11.5)}; font-weight: 600; }
    .toc-l2 { font-size: ${px(13.5)}; font-weight: 700; }
    .toc-l3 { font-size: ${px(12.5)}; padding-inline-start: 16px; }
    .toc-l4 { font-size: ${px(12)}; padding-inline-start: 30px; }
    .toc-l5 { font-size: ${px(11.5)}; padding-inline-start: 42px; }
    .toc-l6 { font-size: ${px(11)}; padding-inline-start: 52px; }
    .page-sheet h1, .page-sheet h2, .page-sheet h3, .page-sheet h4, .page-sheet h5, .page-sheet h6 { scroll-margin-top: 16px; }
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
  <script>${PREVIEW_NAVIGATION_SCRIPT}</script>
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

const LTR_PREVIEW_PALETTES: Partial<Record<PdfTheme, LtrPreviewPalette>> = {
  "academic-clean": {
    canvasBg: "#d4d8e0",
    paperBg: "#ffffff",
    textCol: "#18181b",
    headingCol: "#0f172a",
    subheadingCol: "#334155",
    accent: "#6366f1",
    muted: "#64748b",
    coverBg: "#1e293b",
    coverBorder: "#6366f1",
    coverTitle: "#f8fafc",
    coverDesc: "#cbd5e1",
    markBg: "#fef08a",
    markFg: "#18181b",
    strongCol: "#0f172a",
    listGuide: "#cbd5e1",
    quoteBg: "#f8fafc",
    quoteText: "#334155",
    tableHdrBg: "#f1f5f9",
    tableBorder: "#e2e8f0",
    codeBg: "#f8fafc",
    codeBorder: "#e2e8f0",
    codeFg: "#0f172a",
    inlineCodeBg: "#f1f5f9",
    inlineCodeFg: "#4338ca",
    quranBg: "#fbf6e6",
    quranBorder: "#d4af37",
    quranHdr: "#123a2c",
    quranText: "#262626",
    calloutBg: "#eef2ff",
    calloutHeader: "#3730a3",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.5,
    lineHeight: 1.68,
    isDark: false,
  },
  "editorial-serif": {
    canvasBg: "#ded8cc",
    paperBg: "#fdfbf7",
    textCol: "#1f2421",
    headingCol: "#1b3b4b",
    subheadingCol: "#2c5263",
    accent: "#b45309",
    muted: "#6b7280",
    coverBg: "#1b3b4b",
    coverBorder: "#d97706",
    coverTitle: "#fdfbf7",
    coverDesc: "#d6e4ea",
    markBg: "#fde68a",
    markFg: "#1f2421",
    strongCol: "#142c38",
    listGuide: "#dfd5c2",
    quoteBg: "#f7f2e8",
    quoteText: "#2c3430",
    tableHdrBg: "#f3ede0",
    tableBorder: "#dfd5c2",
    codeBg: "#f5f0e6",
    codeBorder: "#e4dac7",
    codeFg: "#1b3b4b",
    inlineCodeBg: "#f3ede0",
    inlineCodeFg: "#9a3412",
    quranBg: "#fbf6e6",
    quranBorder: "#d4af37",
    quranHdr: "#1b3b4b",
    quranText: "#1f2421",
    calloutBg: "#fef3c7",
    calloutHeader: "#92400e",
    fontFamily: '"Amiri", Georgia, serif',
    headingFont: '"Amiri", Georgia, serif',
    bodySize: 15.0,
    lineHeight: 1.78,
    justify: true,
    isDark: false,
  },
  "sepia-reader": {
    canvasBg: "#dcd3c0",
    paperBg: "#f8f3e6",
    textCol: "#2d241b",
    headingCol: "#5c3d2e",
    subheadingCol: "#7c533c",
    accent: "#b7791f",
    muted: "#7d6b56",
    coverBg: "#3f2a1d",
    coverBorder: "#d69e2e",
    coverTitle: "#faf3e0",
    coverDesc: "#e8dcc4",
    markBg: "#f3dfa2",
    markFg: "#2d241b",
    strongCol: "#462c1e",
    listGuide: "#dacba9",
    quoteBg: "#f2ead7",
    quoteText: "#3d2f22",
    tableHdrBg: "#efe5ce",
    tableBorder: "#dacba9",
    codeBg: "#f1e8d4",
    codeBorder: "#ddd0b4",
    codeFg: "#4a3222",
    inlineCodeBg: "#ede2c8",
    inlineCodeFg: "#5c3d2e",
    quranBg: "#f6edd9",
    quranBorder: "#b7791f",
    quranHdr: "#5c3d2e",
    quranText: "#2d241b",
    calloutBg: "#f3ead4",
    calloutHeader: "#7c533c",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.8,
    lineHeight: 1.72,
    isDark: false,
  },
  "forest-sage": {
    canvasBg: "#d3ddd6",
    paperBg: "#f8faf8",
    textCol: "#1e2923",
    headingCol: "#14532d",
    subheadingCol: "#166534",
    accent: "#0f766e",
    muted: "#5f7167",
    coverBg: "#133a27",
    coverBorder: "#34d399",
    coverTitle: "#f0fdf4",
    coverDesc: "#bbf7d0",
    markBg: "#d9f99d",
    markFg: "#1e2923",
    strongCol: "#14532d",
    listGuide: "#c5dace",
    quoteBg: "#eef6f1",
    quoteText: "#243b2f",
    tableHdrBg: "#e8f3ec",
    tableBorder: "#cce0d4",
    codeBg: "#eef5f0",
    codeBorder: "#d1e2d7",
    codeFg: "#14532d",
    inlineCodeBg: "#e7f3ec",
    inlineCodeFg: "#0f766e",
    quranBg: "#f6f4e6",
    quranBorder: "#b89334",
    quranHdr: "#14532d",
    quranText: "#1e2923",
    calloutBg: "#ecfdf5",
    calloutHeader: "#065f46",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.5,
    lineHeight: 1.68,
    isDark: false,
  },
  "minimal-dark": {
    canvasBg: "#090b0f",
    paperBg: "#0f1115",
    paperBorder: "#262b36",
    textCol: "#e2e8f0",
    headingCol: "#c7d2fe",
    subheadingCol: "#e2e8f0",
    accent: "#6366f1",
    muted: "#94a3b8",
    coverBg: "#11141c",
    coverBorder: "#6366f1",
    coverTitle: "#eef2ff",
    coverDesc: "#cbd5e1",
    markBg: "#4c3b11",
    markFg: "#fef3c7",
    strongCol: "#f8fafc",
    listGuide: "#2e3545",
    quoteBg: "#161920",
    quoteText: "#cbd5e1",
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
    calloutBg: "#161920",
    calloutHeader: "#818cf8",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.5,
    lineHeight: 1.7,
    isDark: true,
  },
  "nord-slate": {
    canvasBg: "#12161f",
    paperBg: "#1b212c",
    paperBorder: "#2e384b",
    textCol: "#e5e9f0",
    headingCol: "#88c0d0",
    subheadingCol: "#8fbcbb",
    accent: "#5e81ac",
    muted: "#94a3b8",
    coverBg: "#141923",
    coverBorder: "#88c0d0",
    coverTitle: "#eceff4",
    coverDesc: "#d8dee9",
    markBg: "#4c4322",
    markFg: "#fef3c7",
    strongCol: "#eceff4",
    listGuide: "#344055",
    quoteBg: "#222a38",
    quoteText: "#d8dee9",
    tableHdrBg: "#232b39",
    tableBorder: "#344055",
    codeBg: "#232b39",
    codeBorder: "#344055",
    codeFg: "#e5e9f0",
    inlineCodeBg: "#283244",
    inlineCodeFg: "#88c0d0",
    quranBg: "#1e2928",
    quranBorder: "#d4af37",
    quranHdr: "#d4af37",
    quranText: "#f8f5ec",
    calloutBg: "#222a38",
    calloutHeader: "#88c0d0",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.5,
    lineHeight: 1.7,
    isDark: true,
  },
  "obsidian-amber": {
    canvasBg: "#0b0a09",
    paperBg: "#141210",
    paperBorder: "#2c2621",
    textCol: "#ede7dc",
    headingCol: "#f59e0b",
    subheadingCol: "#fbbf24",
    accent: "#d97706",
    muted: "#a89984",
    coverBg: "#181411",
    coverBorder: "#f59e0b",
    coverTitle: "#fef3c7",
    coverDesc: "#e7decb",
    markBg: "#523b12",
    markFg: "#fef3c7",
    strongCol: "#fef3c7",
    listGuide: "#362f28",
    quoteBg: "#1c1814",
    quoteText: "#e0d7c7",
    tableHdrBg: "#1e1a16",
    tableBorder: "#322b25",
    codeBg: "#1d1a17",
    codeBorder: "#322b25",
    codeFg: "#f3eadb",
    inlineCodeBg: "#25201b",
    inlineCodeFg: "#fbbf24",
    quranBg: "#1d1b15",
    quranBorder: "#d97706",
    quranHdr: "#f59e0b",
    quranText: "#f8f3e6",
    calloutBg: "#1c1814",
    calloutHeader: "#f59e0b",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 13.5,
    lineHeight: 1.7,
    isDark: true,
  },
  "compact-study-sheet": {
    canvasBg: "#d4d8e0",
    paperBg: "#ffffff",
    textCol: "#111827",
    headingCol: "#312e81",
    subheadingCol: "#1f2937",
    accent: "#4f46e5",
    muted: "#64748b",
    coverBg: "#1e293b",
    coverBorder: "#6366f1",
    coverTitle: "#f8fafc",
    coverDesc: "#cbd5e1",
    markBg: "#fef08a",
    markFg: "#111827",
    strongCol: "#0f172a",
    listGuide: "#cbd5e1",
    quoteBg: "#f8fafc",
    quoteText: "#1f2937",
    tableHdrBg: "#f3f4f6",
    tableBorder: "#d1d5db",
    codeBg: "#f9fafb",
    codeBorder: "#e5e7eb",
    codeFg: "#111827",
    inlineCodeBg: "#f3f4f6",
    inlineCodeFg: "#4338ca",
    quranBg: "#fbf6e6",
    quranBorder: "#d4af37",
    quranHdr: "#123a2c",
    quranText: "#262626",
    calloutBg: "#eef2ff",
    calloutHeader: "#3730a3",
    fontFamily: '"Inter", sans-serif',
    headingFont: '"Inter", sans-serif',
    bodySize: 12,
    lineHeight: 1.48,
    dense: true,
    isDark: false,
  },
};

function buildLtrPreviewCss(
  pal: LtrPreviewPalette,
  dir: string,
  padding: string,
  px: (base: number) => string
): string {
  const cardBorder = pal.paperBorder ? `border: 1px solid ${pal.paperBorder};` : "";
  const isDense = Boolean(pal.dense);
  const h1Size = isDense ? 16.5 : 20;
  const h2Size = isDense ? 13.5 : 16.5;
  const h3Size = isDense ? 12.5 : 14;
  const h4Size = isDense ? 11.8 : 13;
  const h5Size = isDense ? 11.2 : 12.2;
  const h6Size = isDense ? 10.8 : 11.6;
  const h2Css = isDense
    ? `font-size: ${px(h2Size)}; color: ${pal.headingCol}; background: ${pal.calloutBg}; padding: 4px 8px; border-radius: 4px; margin: 12px 0 6px;`
    : `font-size: ${px(h2Size)}; color: ${pal.headingCol}; border-bottom: 1px solid ${pal.tableBorder}; padding-bottom: 5px; margin: 18px 0 8px;`;
  const ocCss = pal.isDark
    ? `
        .obsidian-callout { margin: 12px 0; padding: 10px 14px; border-radius: 8px; border-inline-start: 3px solid ${pal.accent}; background: ${pal.calloutBg}; }
        .oc-header { font-family: ${pal.headingFont}; font-weight: 600; font-size: ${px(12)}; color: ${pal.calloutHeader}; margin-bottom: 4px; }
        .oc-info, .oc-note { border-inline-start-color: #38bdf8; }
        .oc-info .oc-header, .oc-note .oc-header { color: #38bdf8; }
        .oc-tip, .oc-hint, .oc-important { border-inline-start-color: #10b981; }
        .oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header { color: #34d399; }
        .oc-warning, .oc-caution { background: #1e1910; border-inline-start-color: #f59e0b; }
        .oc-warning .oc-header, .oc-caution .oc-header { color: #fbbf24; }
        .oc-danger, .oc-error { background: #211316; border-inline-start-color: #ef4444; }
        .oc-danger .oc-header, .oc-error .oc-header { color: #f87171; }
      `
    : `
        .obsidian-callout { margin: ${isDense ? "8px 0" : "12px 0"}; padding: ${isDense ? "7px 10px" : "10px 14px"}; border-radius: ${isDense ? "5px" : "6px"}; border-inline-start: ${isDense ? "3px" : "3.5px"} solid ${pal.accent}; background: ${pal.calloutBg}; }
        .oc-header { font-family: ${pal.headingFont}; font-weight: ${isDense ? "700" : "650"}; font-size: ${px(isDense ? 11 : 12)}; color: ${pal.calloutHeader}; margin-bottom: 4px; }
        .oc-info, .oc-note { border-inline-start-color: #1d5c8a; background: #eff6ff; }
        .oc-info .oc-header, .oc-note .oc-header { color: #1d5c8a; }
        .oc-tip, .oc-hint, .oc-important { border-inline-start-color: #10b981; background: #ecfdf5; }
        .oc-tip .oc-header, .oc-hint .oc-header, .oc-important .oc-header { color: #065f46; }
        .oc-warning, .oc-caution { border-inline-start-color: #b07d2b; background: #fffbeb; }
        .oc-warning .oc-header, .oc-caution .oc-header { color: #92400e; }
        .oc-danger, .oc-error { border-inline-start-color: #b91c1c; background: #fef2f2; }
        .oc-danger .oc-header, .oc-error .oc-header { color: #b91c1c; }
      `;

  return `
    body { background: ${pal.canvasBg}; color: ${pal.textCol}; font-family: ${pal.fontFamily}; font-size: ${px(pal.bodySize)}; line-height: ${pal.lineHeight}; direction: ${dir}; ${pal.justify ? "text-align: justify;" : ""} }
    .cover-card { background: ${pal.coverBg}; color: ${pal.coverBorder}; }
    .cover-title { font-family: ${pal.headingFont}; color: ${pal.coverTitle}; }
    .cover-description { font-family: ${pal.fontFamily}; color: ${pal.coverDesc}; }
    .toc-card, .page-sheet { background: ${pal.paperBg}; color: ${pal.textCol}; ${cardBorder} }
    .toc-title { font-family: ${pal.headingFont}; color: ${pal.headingCol}; border-bottom-color: ${pal.accent}; }
    .toc-text { color: ${pal.isDark ? pal.textCol : pal.headingCol}; }
    .toc-num { color: ${pal.isDark ? pal.headingCol : pal.accent}; }
    .page-sheet { padding: ${padding}; }
    .page-header { color: ${pal.muted}; ${pal.paperBorder ? `border-bottom-color: ${pal.paperBorder};` : ""} ${isDense ? "font-weight: 600;" : ""} }
    h1, h2, h3, h4, h5, h6 { font-family: ${pal.headingFont}; }
    h1 { font-size: ${px(h1Size)}; color: ${pal.headingCol}; border-bottom: ${isDense ? "1.5px" : "2px"} solid ${pal.accent}; padding-bottom: ${isDense ? "4px" : "8px"}; margin: 0 0 ${isDense ? "10px" : "14px"}; }
    h2 { ${h2Css} }
    h3 { font-size: ${px(h3Size)}; color: ${pal.subheadingCol}; border-inline-start: 3px solid ${pal.accent}; padding-inline-start: 9px; margin: ${isDense ? "10px 0 4px" : "14px 0 6px"}; }
    h4, h5, h6 { color: ${pal.subheadingCol}; font-weight: 600; margin: ${isDense ? "8px 0 4px" : "12px 0 5px"}; }
    h4 { font-size: ${px(h4Size)}; }
    h5 { font-size: ${px(h5Size)}; }
    h6 { font-size: ${px(h6Size)}; }
    strong { color: ${pal.strongCol}; }
    .page-sheet ul, .page-sheet ol { padding-inline-start: ${isDense ? "16px" : "18px"}; margin: ${isDense ? "10px 0" : "12px 0"}; }
    .page-sheet li { margin: ${isDense ? "6px 0" : "8px 0"}; }
    .page-sheet li > ul { padding-inline-start: ${isDense ? "12px" : "13px"}; margin: ${isDense ? "5px 0" : "6px 0"}; border-inline-start: 1px solid ${pal.listGuide}; }
    .page-sheet li > ol { padding-inline-start: ${isDense ? "18px" : "20px"}; margin: ${isDense ? "5px 0" : "6px 0"}; border-inline-start: 1px solid ${pal.listGuide}; }
    mark { background: ${pal.markBg}; color: ${pal.markFg}; padding: ${isDense ? "0 3px" : "1px 4px"}; border-radius: ${isDense ? "2px" : "3px"}; }
    .wikilink { color: ${pal.isDark ? pal.headingCol : pal.accent}; border-bottom: 1px dashed ${pal.accent}; }
    code { font-family: "JetBrains Mono", monospace; font-size: ${px(isDense ? 10.8 : 11.5)}; background: ${pal.inlineCodeBg}; color: ${pal.inlineCodeFg}; padding: ${isDense ? "1px 4px" : "2px 5px"}; border-radius: ${isDense ? "3px" : "4px"}; }
    pre { background: ${pal.codeBg}; border: 1px solid ${pal.codeBorder}; border-radius: ${pal.isDark ? "8px" : isDense ? "5px" : "6px"}; padding: ${isDense ? "10px" : "12px"}; font-size: ${px(isDense ? 10.8 : 11.5)}; color: ${pal.codeFg}; }
    blockquote { padding: ${isDense ? "7px 12px" : "10px 14px"}; border-inline-start: ${isDense ? "2.5px" : "3px"} solid ${pal.accent}; background: ${pal.quoteBg}; border-radius: ${pal.isDark ? "6px" : "4px"}; color: ${pal.quoteText}; }
    hr { border: none; height: 1px; background: ${pal.accent}; opacity: 0.55; margin: 16px 28%; }
    table { width: 100%; border-collapse: collapse; margin: ${isDense ? "8px 0" : "12px 0"}; font-size: ${px(isDense ? 11.2 : 12.5)}; }
    th, td { border: 1px solid ${pal.tableBorder}; padding: ${isDense ? "4px 7px" : "7px 10px"}; text-align: start; }
    th { background: ${pal.tableHdrBg}; color: ${pal.headingCol}; font-family: ${pal.headingFont}; font-weight: 600; }
    .quran-callout { margin: ${isDense ? "10px 0" : "14px 0"}; background: ${pal.quranBg}; border: 1px solid ${pal.tableBorder}; border-right: ${isDense ? "3px" : "4px"} solid ${pal.quranBorder}; border-radius: ${pal.isDark ? "8px" : isDense ? "4px" : "6px"}; padding: ${isDense ? "8px 12px" : "12px 16px"}; text-align: center; }
    .qc-header { color: ${pal.quranHdr}; font-weight: 700; font-size: ${px(12)}; margin-bottom: 4px; }
    .qc-text { font-family: "Amiri", serif; font-size: ${px(isDense ? 16 : 17)}; color: ${pal.quranText}; direction: rtl; }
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
  const ltrPalette = LTR_PREVIEW_PALETTES[theme] ?? LTR_PREVIEW_PALETTES["academic-clean"]!;
  return buildLtrPreviewCss(ltrPalette, dir, padding, px);
}
