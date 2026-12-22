import React, { useMemo } from "react";
import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MarkdownSplitViewProps } from "@/interfaces/props/markdown-split-view-props";
import { TRANSLATIONS } from "@/lib/i18n";
import { buildPreviewHtml, getPageSizeFactor } from "@/lib/markdown-preview";

export const MarkdownSplitView: React.FC<MarkdownSplitViewProps> = ({
  uiLocale,
  markdownText,
  onMarkdownTextChange,
  markdownOpts,
  customCoverPreviewUrl,
  tocPages,
  tocHeadingCount,
}) => {
  const t = TRANSLATIONS[uiLocale];

  const previewHtml = useMemo(
    () =>
      buildPreviewHtml(
        markdownText,
        markdownOpts,
        tocPages,
        customCoverPreviewUrl
      ),
    [markdownText, markdownOpts, tocPages, customCoverPreviewUrl]
  );

  // Explicit layout key guarantees WebKitGTK / Tauri WebView repaints immediately on ANY layout change
  const tocPagesKey = markdownOpts.includeToc ? (tocPages?.join(",") ?? "") : "";
  const coverKey = `${markdownOpts.includeCover}-${markdownOpts.customCoverImage ?? ""}-${markdownOpts.customCoverFit}-${markdownOpts.customCoverOverlayText}-${customCoverPreviewUrl ? customCoverPreviewUrl.length : 0}`;
  const previewLayoutKey = `${markdownOpts.theme}-${markdownOpts.pageSize}-${markdownOpts.margins}-${markdownOpts.fontScale}-${markdownOpts.rtl}-${coverKey}-${markdownOpts.includeToc}-${markdownOpts.dropFirstH1}-${markdownOpts.title}-${markdownOpts.description}-${tocPagesKey}`;

  const effectivePct = Math.round(
    getPageSizeFactor(markdownOpts.pageSize) *
      (markdownOpts.fontScale || 1) *
      100
  );

  const insertSnippet = (snippet: string) => {
    onMarkdownTextChange(markdownText.trimEnd() + "\n\n" + snippet + "\n");
  };

  return (
    <div className="grid flex-1 grid-cols-1 divide-y divide-border overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
      {/* Left: Markdown / Obsidian Source Editor */}
      <div className="flex flex-col overflow-hidden bg-background">
        <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-medium text-foreground">
              {t.mdSourceHeader}
            </span>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {t.obsidianReady}
            </Badge>
          </div>

          {/* Quick Obsidian Snippet Inserters */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                insertSnippet(
                  "> [!quran] سورة الإخلاص\n> قُلْ هُوَ اللَّهُ أَحَدٌ\n> اللَّهُ الصَّمَدُ"
                )
              }
              className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-[#D4AF37] transition-colors hover:border-[#D4AF37]/60"
            >
              + [!quran]
            </button>
            <button
              type="button"
              onClick={() =>
                insertSnippet("> [!info] فائدة\n> أضف ==معلومة مهمة== هنا.")
              }
              className="rounded-md border border-border bg-elevated/80 px-1.5 py-0.5 font-mono text-[10px] text-primary transition-colors hover:border-primary/60"
            >
              + Callout
            </button>
          </div>
        </div>

        <textarea
          dir={markdownOpts.rtl ? "rtl" : "ltr"}
          value={markdownText}
          onChange={(e) => onMarkdownTextChange(e.target.value)}
          spellCheck={false}
          placeholder="Write or drop Obsidian Markdown here..."
          className="w-full flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/50"
        />

        <div className="flex items-center justify-between border-t border-border/70 bg-panel/40 px-3 py-1 font-mono text-[10.5px] text-muted-foreground">
          <span>
            {markdownText.split("\n").length} lines ·{" "}
            {markdownText.trim().split(/\s+/).filter(Boolean).length} words
          </span>
          <span>
            {t.indexHeadingsBadge}: {tocHeadingCount}
          </span>
        </div>
      </div>

      {/* Right: Crisp Live Book / PDF Preview (re-mounts cleanly on layout changes!) */}
      <div className="flex flex-col overflow-hidden bg-background/80">
        <div className="flex items-center justify-between border-b border-border/80 bg-panel/50 px-3 py-1.5">
          <div className="flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-medium text-foreground">
              {t.livePdfPreviewHeader}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <Badge variant="default" className="font-mono text-[10px] uppercase">
              {markdownOpts.pageSize}
            </Badge>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {effectivePct}%
            </Badge>
            <span className="hidden xl:inline">{markdownOpts.theme}</span>
          </div>
        </div>
        <div className="flex-1 overflow-hidden p-2">
          <iframe
            key={previewLayoutKey}
            title="Markdown Live PDF Preview"
            srcDoc={previewHtml}
            className="h-full w-full rounded-xl border border-border bg-panel shadow-inner"
          />
        </div>
      </div>
    </div>
  );
};
