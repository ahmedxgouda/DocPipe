import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
} from "react";
import { pageImageToCanvasItem } from "@/lib/canvas-items";
import {
  checkMissingMarkdownImages,
  exportCardsToApkg,
  exportMarkdownToPdf,
  pickSavePathDialog,
  PipelineCancelledError,
  pushCardsToAnki,
  rasterizePdfPages,
} from "@/lib/tauri-api";
import { validatePageRange } from "@/lib/utils";
import type { ActivePipelineRun } from "@/types/active-pipeline-run";
import type { AnkiOptions } from "@/types/anki-options";
import type { AnkiStatus } from "@/types/anki-status";
import type { CanvasItem } from "@/types/canvas-item";
import type { CardSubmission } from "@/types/card-submission";
import type { CenterView } from "@/types/center-view";
import type { ImageOptions } from "@/types/image-options";
import type { MarkdownOptions } from "@/types/markdown-options";
import type { MarkdownPdfResult } from "@/types/markdown-pdf-result";
import type { PdfMetadata } from "@/types/pdf-metadata";
import type { PipelineCallControl } from "@/types/pipeline-call-control";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { StageProgressEvent } from "@/types/stage-progress-event";
import type { StatusBanner } from "@/types/status-banner";

interface UsePipelineActionsDeps {
  preset: PipelinePreset;
  setPreset: Dispatch<SetStateAction<PipelinePreset>>;
  centerView: CenterView;
  setCenterView: Dispatch<SetStateAction<CenterView>>;
  markdownText: string;
  markdownOpts: MarkdownOptions;
  imageOpts: ImageOptions;
  ankiOpts: AnkiOptions;
  ankiUrl: string;
  ankiStatus: AnkiStatus;
  pdfMeta: PdfMetadata | null;
  setPdfMeta: Dispatch<SetStateAction<PdfMetadata | null>>;
  pageRange: string;
  setPageRange: Dispatch<SetStateAction<string>>;
  lastPdfResult: MarkdownPdfResult | null;
  setLastPdfResult: Dispatch<SetStateAction<MarkdownPdfResult | null>>;
  items: CanvasItem[];
  setItems: Dispatch<SetStateAction<CanvasItem[]>>;
  setPendingSkeletonCount: Dispatch<SetStateAction<number>>;
  setFocusedIndex: Dispatch<SetStateAction<number>>;
  isRunning: boolean;
  activeRunRef: MutableRefObject<ActivePipelineRun | null>;
  beginPipelineRun: () => PipelineCallControl & {
    runId: string;
    signal: AbortSignal;
  };
  endPipelineRun: (runId: string) => void;
  handlePipelineError: (err: unknown, signal?: AbortSignal) => void;
  notify: (kind: StatusBanner["kind"], text: string) => void;
  setProgress: (ev: StageProgressEvent | null) => void;
  setCompletedStages: Dispatch<SetStateAction<Set<PipelineStage>>>;
  markStageCompleted: (stage: PipelineStage) => void;
  setStatusBanner: (banner: StatusBanner | null) => void;
  onMissingImagesDetected: (missing: string[], pendingExport: boolean) => void;
}

export function usePipelineActions({
  preset,
  setPreset,
  centerView,
  setCenterView,
  markdownText,
  markdownOpts,
  imageOpts,
  ankiOpts,
  ankiUrl,
  ankiStatus,
  pdfMeta,
  setPdfMeta,
  pageRange,
  setPageRange,
  lastPdfResult,
  setLastPdfResult,
  items,
  setItems,
  setPendingSkeletonCount,
  setFocusedIndex,
  isRunning,
  activeRunRef,
  beginPipelineRun,
  endPipelineRun,
  handlePipelineError,
  notify,
  setProgress,
  setCompletedStages,
  markStageCompleted,
  setStatusBanner,
  onMissingImagesDetected,
}: UsePipelineActionsDeps) {
  // Rasterize a PDF into streaming thumbnails
  const runRasterizePdf = useCallback(
    async (
      targetPdfPath: string,
      rangeExpr: string,
      expectedCount: number,
      titleHint?: string,
      control?: PipelineCallControl
    ): Promise<CanvasItem[]> => {
      if (control?.signal?.aborted) {
        throw new PipelineCancelledError();
      }
      setItems([]);
      setPendingSkeletonCount(Math.max(1, expectedCount));
      setCenterView("grid");

      const rendered = await rasterizePdfPages(
        targetPdfPath,
        rangeExpr,
        imageOpts,
        {
          pageCount: Math.max(1, expectedCount),
          title: titleHint ?? markdownOpts.title,
          dark:
            markdownOpts.theme === "arabic-book-dark" ||
            markdownOpts.theme === "minimal-dark",
          rtl: markdownOpts.rtl,
          onProgress: (ev) => {
            if (!control?.signal?.aborted) setProgress(ev);
          },
          onImageReady: (ev) => {
            if (control?.signal?.aborted) return;
            setItems((prev) => [...prev, pageImageToCanvasItem(ev.image)]);
            setPendingSkeletonCount((c) => Math.max(0, c - 1));
          },
        },
        control
      );

      if (control?.signal?.aborted) {
        throw new PipelineCancelledError();
      }
      setPendingSkeletonCount(0);
      const canvasItems = rendered.map(pageImageToCanvasItem);
      setItems(canvasItems);
      setFocusedIndex(0);
      markStageCompleted("images");
      return canvasItems;
    },
    [
      imageOpts,
      markdownOpts.rtl,
      markdownOpts.theme,
      markdownOpts.title,
      markStageCompleted,
      setCenterView,
      setFocusedIndex,
      setItems,
      setPendingSkeletonCount,
      setProgress,
    ]
  );

  // Continue from MD -> PDF directly into Images -> Anki (automatically skipping Cover & Index!)
  const handleContinueToImages = useCallback(async () => {
    if (!lastPdfResult || activeRunRef.current) return;
    setPreset("pdf-to-anki");
    const bodyRange =
      lastPdfResult.frontMatterPages > 0
        ? `${lastPdfResult.bodyStartPage}-${lastPdfResult.pageCount}`
        : "";
    const bodyCount = Math.max(
      1,
      lastPdfResult.pageCount - lastPdfResult.frontMatterPages
    );
    setPdfMeta({
      path: lastPdfResult.pdfPath,
      fileName: lastPdfResult.pdfPath.split(/[\\/]/).pop() || "book.pdf",
      pageCount: lastPdfResult.pageCount,
      fileSizeBytes: 0,
      title: markdownOpts.title,
    });
    setPageRange(bodyRange);

    const control = beginPipelineRun();
    setStatusBanner(null);
    try {
      await runRasterizePdf(
        lastPdfResult.pdfPath,
        bodyRange,
        bodyCount,
        markdownOpts.title,
        control
      );
      notify(
        "success",
        lastPdfResult.frontMatterPages > 0
          ? `Rendered ${bodyCount} body pages (${lastPdfResult.frontMatterPages} Cover/Index pages excluded from Anki)`
          : `Rendered ${bodyCount} pages ready for Anki`
      );
    } catch (err) {
      handlePipelineError(err, control.signal);
    } finally {
      endPipelineRun(control.runId);
    }
  }, [
    activeRunRef,
    beginPipelineRun,
    endPipelineRun,
    handlePipelineError,
    lastPdfResult,
    markdownOpts.title,
    notify,
    runRasterizePdf,
    setPageRange,
    setPdfMeta,
    setPreset,
    setStatusBanner,
  ]);

  // Push or Export selected cards to Anki / .apkg
  const deliverCardsToAnki = useCallback(
    async (cardItems: CanvasItem[], control?: PipelineCallControl) => {
      if (control?.signal?.aborted) {
        throw new PipelineCancelledError();
      }
      const selected = cardItems.filter((i) => i.selected);
      if (selected.length === 0) {
        notify("error", "Select at least one page or image first.");
        return;
      }
      const submissions: CardSubmission[] = selected.map((c) => ({
        id: c.id,
        imagePath: c.path,
        imageName: c.name,
        frontText: c.frontText,
        backText: c.backText,
        extraText: c.extraText || null,
      }));

      if (ankiStatus.connected) {
        setProgress({
          stage: "anki",
          status: "running",
          current: 0,
          total: submissions.length,
          percent: 30,
          message: `Pushing ${submissions.length} cards to ${ankiOpts.deckName}...`,
        });
        const summary = await pushCardsToAnki(
          submissions,
          ankiOpts,
          ankiUrl,
          control
        );
        if (control?.signal?.aborted) throw new PipelineCancelledError();
        markStageCompleted("anki");
        notify(
          "success",
          `Pushed ${summary.added} card(s) to "${summary.deckName}"${
            summary.skippedDuplicates > 0
              ? ` · ${summary.skippedDuplicates} duplicate(s) skipped`
              : ""
          }`
        );
      } else {
        const defaultName = `${ankiOpts.deckName.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, "_") || "deck"}.apkg`;
        const outPath = await pickSavePathDialog(defaultName, "apkg");
        if (!outPath) return;
        if (control?.signal?.aborted) throw new PipelineCancelledError();
        setProgress({
          stage: "anki",
          status: "running",
          current: 0,
          total: submissions.length,
          percent: 15,
          message: `Packaging ${submissions.length} cards into .apkg...`,
        });
        const summary = await exportCardsToApkg(
          submissions,
          ankiOpts,
          outPath,
          control
        );
        if (control?.signal?.aborted) throw new PipelineCancelledError();
        markStageCompleted("anki");
        notify(
          "success",
          `Exported ${summary.cardCount} cards to ${summary.outputPath}`
        );
      }
    },
    [
      ankiOpts,
      ankiStatus.connected,
      ankiUrl,
      markStageCompleted,
      notify,
      setProgress,
    ]
  );

  // Execute the primary pipeline action
  const executePrimaryAction = useCallback(
    async (overrideMdOpts?: MarkdownOptions, skipImageCheck = false) => {
      if (isRunning || activeRunRef.current) return;
      const effectiveMdOpts = overrideMdOpts ?? markdownOpts;

      const needsMdPdf =
        preset === "md-to-pdf" ||
        (preset === "full-flow" && !(centerView === "grid" && items.length > 0));

      if (needsMdPdf && !skipImageCheck) {
        try {
          const missing = await checkMissingMarkdownImages(
            markdownText,
            effectiveMdOpts
          );
          if (missing.length > 0) {
            onMissingImagesDetected(missing, true);
            return;
          }
        } catch {
          // Non-fatal; proceed to render
        }
      }

      const control = beginPipelineRun();
      setCompletedStages(new Set());
      setStatusBanner(null);

      try {
        if (preset === "md-to-pdf") {
          const defaultFile = `${effectiveMdOpts.title.replace(/\s+/g, "_") || "book"}.pdf`;
          const savePath = await pickSavePathDialog(defaultFile, "pdf");
          if (!savePath) return;
          if (control.signal.aborted) throw new PipelineCancelledError();

          setProgress({
            stage: "markdown",
            status: "running",
            current: 0,
            total: 6,
            percent: 5,
            message: "Compiling Markdown, Obsidian syntax & Index...",
          });

          const pdfRes = await exportMarkdownToPdf(
            markdownText,
            effectiveMdOpts,
            savePath,
            control
          );
          if (control.signal.aborted) throw new PipelineCancelledError();
          setLastPdfResult(pdfRes);
          setCompletedStages(new Set(["markdown", "pdf"]));
          notify(
            "success",
            `Exported PDF (${pdfRes.pageCount} pages, ${pdfRes.tocEntryCount} index entries) → ${pdfRes.pdfPath}`
          );
        } else if (preset === "full-flow") {
          if (centerView === "grid" && items.length > 0) {
            await deliverCardsToAnki(items, control);
            return;
          }

          setProgress({
            stage: "markdown",
            status: "running",
            current: 0,
            total: 6,
            percent: 5,
            message: "Building Book PDF & detecting Index pages to skip...",
          });
          const pdfRes = await exportMarkdownToPdf(
            markdownText,
            effectiveMdOpts,
            null,
            control
          );
          if (control.signal.aborted) throw new PipelineCancelledError();
          setLastPdfResult(pdfRes);
          setCompletedStages(new Set(["markdown", "pdf"]));

          const bodyRange =
            pdfRes.frontMatterPages > 0
              ? `${pdfRes.bodyStartPage}-${pdfRes.pageCount}`
              : "";
          const bodyPageCount = Math.max(
            1,
            pdfRes.pageCount - pdfRes.frontMatterPages
          );
          setPdfMeta({
            path: pdfRes.pdfPath,
            fileName: `${effectiveMdOpts.title || "book"}.pdf`,
            pageCount: pdfRes.pageCount,
            fileSizeBytes: 0,
            title: effectiveMdOpts.title,
          });
          setPageRange(bodyRange);

          const renderedItems = await runRasterizePdf(
            pdfRes.pdfPath,
            bodyRange,
            bodyPageCount,
            effectiveMdOpts.title,
            control
          );
          if (control.signal.aborted) throw new PipelineCancelledError();

          await deliverCardsToAnki(renderedItems, control);
        } else {
          await deliverCardsToAnki(items, control);
        }
      } catch (err) {
        handlePipelineError(err, control.signal);
      } finally {
        endPipelineRun(control.runId);
      }
    },
    [
      activeRunRef,
      beginPipelineRun,
      centerView,
      deliverCardsToAnki,
      endPipelineRun,
      handlePipelineError,
      isRunning,
      items,
      markdownOpts,
      markdownText,
      notify,
      onMissingImagesDetected,
      preset,
      runRasterizePdf,
      setCompletedStages,
      setLastPdfResult,
      setPageRange,
      setPdfMeta,
      setProgress,
      setStatusBanner,
    ]
  );

  const handleRunPrimaryAction = useCallback(() => {
    void executePrimaryAction();
  }, [executePrimaryAction]);

  // Manual re-rasterization when user changes page range or DPI on an existing PDF
  const handleRasterizeNow = useCallback(async () => {
    if (!pdfMeta || isRunning || activeRunRef.current) return;
    const check = validatePageRange(pageRange, pdfMeta.pageCount);
    if (!check.valid) return;
    const control = beginPipelineRun();
    setStatusBanner(null);
    try {
      await runRasterizePdf(
        pdfMeta.path,
        pageRange,
        check.pages.length,
        pdfMeta.fileName,
        control
      );
      notify(
        "success",
        `Re-rendered ${check.pages.length} page(s) at ${imageOpts.dpi} DPI`
      );
    } catch (err) {
      handlePipelineError(err, control.signal);
    } finally {
      endPipelineRun(control.runId);
    }
  }, [
    activeRunRef,
    beginPipelineRun,
    endPipelineRun,
    handlePipelineError,
    imageOpts.dpi,
    isRunning,
    notify,
    pageRange,
    pdfMeta,
    runRasterizePdf,
    setStatusBanner,
  ]);

  return {
    runRasterizePdf,
    handleContinueToImages,
    executePrimaryAction,
    handleRunPrimaryAction,
    handleRasterizeNow,
  };
}
