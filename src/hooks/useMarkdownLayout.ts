import { useEffect, useMemo, useRef, useState } from "react";
import { estimateMarkdownLayout } from "@/lib/markdown-preview";
import { measureMarkdownLayout } from "@/lib/tauri-api";
import type { MarkdownLayoutMetrics } from "@/interfaces/markdown-layout-metrics";
import type { MarkdownOptions } from "@/interfaces/markdown-options";

export function useMarkdownLayout(
  enabled: boolean,
  markdownText: string,
  markdownOpts: MarkdownOptions
) {
  const [layoutMetrics, setLayoutMetrics] =
    useState<MarkdownLayoutMetrics | null>(null);
  const layoutReqIdRef = useRef(0);

  // Measure exact PDF page count and TOC entry page numbers via Typst layout engine (debounced)
  useEffect(() => {
    if (!enabled || !markdownText.trim()) {
      setLayoutMetrics(null);
      return;
    }

    const reqId = ++layoutReqIdRef.current;
    const timer = setTimeout(() => {
      measureMarkdownLayout(markdownText, markdownOpts)
        .then((metrics) => {
          if (layoutReqIdRef.current === reqId) {
            setLayoutMetrics(metrics);
          }
        })
        .catch(() => {
          // Keep fallback estimate on transient error
        });
    }, 180);

    return () => clearTimeout(timer);
  }, [enabled, markdownOpts, markdownText]);

  const fallbackLayoutMetrics = useMemo(
    () => estimateMarkdownLayout(markdownText, markdownOpts),
    [markdownOpts, markdownText]
  );

  const estimatedMdPages = useMemo(() => {
    if (!markdownText.trim()) return 0;
    return layoutMetrics?.pageCount ?? fallbackLayoutMetrics.pageCount;
  }, [fallbackLayoutMetrics.pageCount, layoutMetrics?.pageCount, markdownText]);

  return {
    layoutMetrics,
    estimatedMdPages,
    tocPages: layoutMetrics?.tocPages,
  };
}
