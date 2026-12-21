import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
} from "react";
import { pageImageToCanvasItem } from "@/lib/canvas-items";
import {
  SAMPLE_ARABIC_MARKDOWN,
  SAMPLE_ENGLISH_MARKDOWN,
} from "@/lib/markdown-preview";
import {
  checkMissingMarkdownImages,
  importImageFiles,
  inspectPdfFile,
  pickDirectoryDialog,
  pickFilesDialog,
  PipelineCancelledError,
  readTextFile,
  subscribePipelineEvents,
} from "@/lib/tauri-api";
import {
  detectFileKind,
  getFileStem,
  isTauriRuntime,
  presetForFileKind,
} from "@/lib/utils";
import type { ActivePipelineRun } from "@/types/active-pipeline-run";
import type { CanvasItem } from "@/types/canvas-item";
import type { CenterView } from "@/types/center-view";
import type { MarkdownOptions } from "@/types/markdown-options";
import type { MarkdownPdfResult } from "@/types/markdown-pdf-result";
import type { PdfMetadata } from "@/types/pdf-metadata";
import type { PipelineCallControl } from "@/types/pipeline-call-control";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { PipelineStage } from "@/types/pipeline-stage";
import type { StageProgressEvent } from "@/types/stage-progress-event";
import type { StatusBanner } from "@/types/status-banner";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";

interface UseFileIngestionDeps {
  preset: PipelinePreset;
  setPreset: Dispatch<SetStateAction<PipelinePreset>>;
  activeStages: Set<PipelineStage>;
  themeMode: ThemeMode;
  uiLocale: UiLocale;
  markdownText: string;
  setMarkdownText: Dispatch<SetStateAction<string>>;
  setMarkdownFilePath: Dispatch<SetStateAction<string | null>>;
  markdownOpts: MarkdownOptions;
  setMarkdownOpts: Dispatch<SetStateAction<MarkdownOptions>>;
  setLastPdfResult: Dispatch<SetStateAction<MarkdownPdfResult | null>>;
  setCenterView: Dispatch<SetStateAction<CenterView>>;
  setPdfMeta: Dispatch<SetStateAction<PdfMetadata | null>>;
  setPageRange: Dispatch<SetStateAction<string>>;
  items: CanvasItem[];
  setItems: Dispatch<SetStateAction<CanvasItem[]>>;
  setPendingSkeletonCount: Dispatch<SetStateAction<number>>;
  activeRunRef: MutableRefObject<ActivePipelineRun | null>;
  beginPipelineRun: () => PipelineCallControl & {
    runId: string;
    signal: AbortSignal;
  };
  endPipelineRun: (runId: string) => void;
  handlePipelineError: (err: unknown, signal?: AbortSignal) => void;
  notify: (kind: StatusBanner["kind"], text: string) => void;
  setProgress: (ev: StageProgressEvent | null) => void;
  markStageCompleted: (stage: PipelineStage) => void;
  setStatusBanner: (banner: StatusBanner | null) => void;
  runRasterizePdf: (
    targetPdfPath: string,
    rangeExpr: string,
    expectedCount: number,
    titleHint?: string,
    control?: PipelineCallControl
  ) => Promise<CanvasItem[]>;
  missingDialogOpen: boolean;
  setMissingDialogOpen: Dispatch<SetStateAction<boolean>>;
  setMissingImages: Dispatch<SetStateAction<string[]>>;
  pendingExportAfterImages: boolean;
  setPendingExportAfterImages: Dispatch<SetStateAction<boolean>>;
  onMissingImagesDetected: (missing: string[], pendingExport: boolean) => void;
  executePrimaryAction: (
    overrideMdOpts?: MarkdownOptions,
    skipImageCheck?: boolean
  ) => Promise<void>;
}

export function useFileIngestion({
  preset,
  setPreset,
  activeStages,
  themeMode,
  uiLocale,
  markdownText,
  setMarkdownText,
  setMarkdownFilePath,
  markdownOpts,
  setMarkdownOpts,
  setLastPdfResult,
  setCenterView,
  setPdfMeta,
  setPageRange,
  items,
  setItems,
  setPendingSkeletonCount,
  activeRunRef,
  beginPipelineRun,
  endPipelineRun,
  handlePipelineError,
  notify,
  setProgress,
  markStageCompleted,
  setStatusBanner,
  runRasterizePdf,
  missingDialogOpen,
  setMissingDialogOpen,
  setMissingImages,
  pendingExportAfterImages,
  setPendingExportAfterImages,
  onMissingImagesDetected,
  executePrimaryAction,
}: UseFileIngestionDeps) {
  // Handle native file paths (from Tauri file dialog or OS drag-drop)
  const handleNativeFilePaths = useCallback(
    async (paths: string[]) => {
      if (!paths.length || activeRunRef.current) return;
      const firstKind = detectFileKind(paths[0]);
      const detectedPreset = presetForFileKind(firstKind, preset);
      if (detectedPreset && detectedPreset !== preset) {
        setPreset(detectedPreset);
      }

      if (firstKind === "markdown") {
        const mdPath = paths[0];
        const content = await readTextFile(mdPath);
        const stem = getFileStem(mdPath);
        const nextOpts: MarkdownOptions = {
          ...markdownOpts,
          title: stem,
          sourceFilePath: mdPath,
        };
        setMarkdownFilePath(mdPath);
        setMarkdownText(content);
        setMarkdownOpts(nextOpts);
        setLastPdfResult(null);
        setCenterView("split");
        notify("info", `Loaded Markdown: ${stem}.md`);

        const missing = await checkMissingMarkdownImages(content, nextOpts);
        if (missing.length > 0) {
          onMissingImagesDetected(missing, false);
        }
      } else if (firstKind === "pdf") {
        const pdfPath = paths[0];
        const control = beginPipelineRun();
        setStatusBanner(null);
        try {
          setProgress({
            stage: "pdf",
            status: "running",
            current: 0,
            total: 1,
            percent: 5,
            message: "Inspecting PDF document...",
          });
          const meta = await inspectPdfFile(pdfPath, control);
          if (control.signal.aborted) throw new PipelineCancelledError();
          const fmPages =
            meta.frontMatterPages &&
            meta.frontMatterPages > 0 &&
            meta.frontMatterPages < meta.pageCount
              ? meta.frontMatterPages
              : 0;
          const bodyRange =
            fmPages > 0 ? `${fmPages + 1}-${meta.pageCount}` : "";
          const bodyCount = Math.max(1, meta.pageCount - fmPages);
          setPdfMeta(meta);
          setPageRange(bodyRange);
          setLastPdfResult(null);
          await runRasterizePdf(
            pdfPath,
            bodyRange,
            bodyCount,
            meta.fileName,
            control
          );
          notify(
            "success",
            fmPages > 0
              ? `Loaded ${meta.fileName} (${bodyCount} body pages · ${fmPages} Cover/Index pages excluded from Anki)`
              : `Loaded ${meta.fileName} (${meta.pageCount} pages)`
          );
        } catch (err) {
          handlePipelineError(err, control.signal);
        } finally {
          endPipelineRun(control.runId);
        }
      } else if (firstKind === "image") {
        const imgPaths = paths.filter((p) => detectFileKind(p) === "image");
        const control = beginPipelineRun();
        setStatusBanner(null);
        setCenterView("grid");
        try {
          const imported = await importImageFiles(imgPaths, control);
          if (control.signal.aborted) throw new PipelineCancelledError();
          const next = imported.map(pageImageToCanvasItem);
          setItems((prev) => {
            const seen = new Set(prev.map((i) => i.id));
            const unique = next.filter((i) => !seen.has(i.id));
            return [...prev, ...unique];
          });
          notify("success", `Imported ${next.length} image(s)`);
        } catch (err) {
          handlePipelineError(err, control.signal);
        } finally {
          endPipelineRun(control.runId);
        }
      }
    },
    [
      activeRunRef,
      beginPipelineRun,
      endPipelineRun,
      handlePipelineError,
      markdownOpts,
      notify,
      onMissingImagesDetected,
      preset,
      runRasterizePdf,
      setCenterView,
      setItems,
      setLastPdfResult,
      setMarkdownFilePath,
      setMarkdownOpts,
      setMarkdownText,
      setPageRange,
      setPdfMeta,
      setPreset,
      setProgress,
      setStatusBanner,
    ]
  );

  // Subscribe to Tauri v2 backend streaming events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    subscribePipelineEvents(
      (ev) => {
        const active = activeRunRef.current;
        if (!active || active.controller.signal.aborted) return;
        setProgress(ev);
        if (ev.status === "completed") {
          markStageCompleted(ev.stage);
        }
      },
      (ev) => {
        const active = activeRunRef.current;
        if (!active || active.controller.signal.aborted) return;
        setItems((prev) => {
          if (prev.some((i) => i.id === ev.image.id)) return prev;
          return [...prev, pageImageToCanvasItem(ev.image)];
        });
        setPendingSkeletonCount((c) => Math.max(0, c - 1));
      },
      (droppedPaths) => {
        void handleNativeFilePaths(droppedPaths);
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [
    activeRunRef,
    handleNativeFilePaths,
    markStageCompleted,
    setItems,
    setPendingSkeletonCount,
    setProgress,
  ]);

  // Handle browser FileList drag-and-drop (also works seamlessly in browser preview)
  const handleBrowserFileDrop = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      if (!files.length || activeRunRef.current) return;
      const firstKind = detectFileKind(files[0].name);
      const nextPreset = presetForFileKind(firstKind, preset);
      if (nextPreset && nextPreset !== preset) {
        setPreset(nextPreset);
      }

      if (firstKind === "markdown") {
        const file = files[0];
        const text = await file.text();
        const stem = getFileStem(file.name);
        setMarkdownFilePath(file.name);
        setMarkdownText(text);
        setMarkdownOpts((prev) => ({ ...prev, title: stem }));
        setLastPdfResult(null);
        setCenterView("split");
        notify("info", `Auto-detected Markdown: ${file.name}`);
      } else if (firstKind === "pdf") {
        const file = files[0];
        const control = beginPipelineRun();
        setStatusBanner(null);
        try {
          const fakeMeta: PdfMetadata = {
            path: file.name,
            fileName: file.name,
            pageCount: 5,
            fileSizeBytes: file.size,
            title: getFileStem(file.name),
          };
          setPdfMeta(fakeMeta);
          setPageRange("");
          await runRasterizePdf(
            file.name,
            "",
            fakeMeta.pageCount,
            file.name,
            control
          );
          notify("success", `Auto-detected PDF: ${file.name}`);
        } catch (err) {
          handlePipelineError(err, control.signal);
        } finally {
          endPipelineRun(control.runId);
        }
      } else if (firstKind === "image") {
        const imgFiles = files.filter((f) => detectFileKind(f.name) === "image");
        const control = beginPipelineRun();
        setStatusBanner(null);
        setCenterView("grid");
        try {
          const loaded: CanvasItem[] = [];
          for (let i = 0; i < imgFiles.length; i++) {
            if (control.signal.aborted) throw new PipelineCancelledError();
            setProgress({
              stage: "images",
              status: "running",
              current: i,
              total: imgFiles.length,
              percent: (i / imgFiles.length) * 100,
              message: `Importing image ${i + 1}/${imgFiles.length}...`,
            });
            const f = imgFiles[i];
            const dataUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ""));
              reader.readAsDataURL(f);
            });
            if (control.signal.aborted) throw new PipelineCancelledError();
            const item: CanvasItem = {
              id: `img-${Date.now()}-${i}`,
              pageNumber: items.length + i + 1,
              name: f.name,
              path: f.name,
              thumbnailDataUrl: dataUrl,
              width: 1200,
              height: 1600,
              sizeBytes: f.size,
              format: f.name.toLowerCase().endsWith(".webp") ? "webp" : "png",
              dpi: null,
              rotation: 0,
              cropped: false,
              selected: true,
              frontText: "",
              backText: "",
              extraText: "",
            };
            loaded.push(item);
            setItems((prev) => [...prev, item]);
          }
          notify("success", `Imported ${loaded.length} image(s)`);
        } catch (err) {
          handlePipelineError(err, control.signal);
        } finally {
          endPipelineRun(control.runId);
        }
      }
    },
    [
      activeRunRef,
      beginPipelineRun,
      endPipelineRun,
      handlePipelineError,
      items.length,
      notify,
      preset,
      runRasterizePdf,
      setCenterView,
      setItems,
      setLastPdfResult,
      setMarkdownFilePath,
      setMarkdownOpts,
      setMarkdownText,
      setPageRange,
      setPdfMeta,
      setPreset,
      setProgress,
      setStatusBanner,
    ]
  );

  // Load Arabic or English sample Markdown
  const handleLoadSampleMarkdown = useCallback(
    (lang: "ar" | "en") => {
      if (!activeStages.has("markdown")) {
        setPreset("full-flow");
      }
      if (lang === "ar") {
        setMarkdownText(SAMPLE_ARABIC_MARKDOWN);
        setMarkdownFilePath("قواعد-النحو-والتدبر.md");
        setMarkdownOpts((prev) => ({
          ...prev,
          title: "قواعد النحو والتدبر",
          description: "ملخص منظم في قواعد النحو مع شواهد قرآنية للمراجعة",
          theme: "arabic-book",
          rtl: true,
          includeCover: true,
          includeToc: true,
        }));
      } else {
        setMarkdownText(SAMPLE_ENGLISH_MARKDOWN);
        setMarkdownFilePath("spaced-repetition-handbook.md");
        setMarkdownOpts((prev) => ({
          ...prev,
          title: "Spaced Repetition Handbook",
          description: "Active recall principles & flashcard pipeline notes",
          theme: themeMode === "dark" ? "minimal-dark" : "academic-clean",
          rtl: false,
          includeCover: true,
          includeToc: true,
        }));
      }
      setLastPdfResult(null);
      setCenterView("split");
      notify(
        "info",
        lang === "ar"
          ? "Loaded Arabic Book sample with Cover, Index & Quran callout"
          : "Loaded English sample with Obsidian syntax & Index"
      );
    },
    [
      activeStages,
      notify,
      setCenterView,
      setLastPdfResult,
      setMarkdownFilePath,
      setMarkdownOpts,
      setMarkdownText,
      setPreset,
      themeMode,
    ]
  );

  // File picker helper (supports Tauri native dialog + browser fallback)
  const triggerFileBrowser = useCallback(
    async (kind: "markdown" | "pdf" | "images" | "any") => {
      if (isTauriRuntime()) {
        const picked = await pickFilesDialog(kind);
        if (picked.length) {
          await handleNativeFilePaths(picked);
        }
        return;
      }
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = kind === "images" || kind === "any";
      input.accept =
        kind === "markdown"
          ? ".md,.markdown"
          : kind === "pdf"
            ? ".pdf"
            : kind === "images"
              ? "image/png,image/jpeg,image/webp"
              : ".md,.markdown,.pdf,image/png,image/jpeg,image/webp";
      input.onchange = () => {
        if (input.files?.length) {
          void handleBrowserFileDrop(input.files);
        }
      };
      input.click();
    },
    [handleBrowserFileDrop, handleNativeFilePaths]
  );

  const handleBrowseImagesDir = useCallback(async () => {
    const dir = await pickDirectoryDialog(
      uiLocale === "ar"
        ? "اختر مجلد الصور الملصقة"
        : "Select folder containing pasted images"
    );
    if (!dir) return;
    const nextOpts = { ...markdownOpts, imagesDir: dir };
    setMarkdownOpts(nextOpts);
    notify(
      "info",
      uiLocale === "ar"
        ? `تم تعيين مجلد الصور: ${dir}`
        : `Images folder set: ${dir}`
    );

    if (missingDialogOpen) {
      const stillMissing = await checkMissingMarkdownImages(
        markdownText,
        nextOpts
      );
      if (stillMissing.length === 0) {
        setMissingDialogOpen(false);
        setMissingImages([]);
        if (pendingExportAfterImages) {
          setPendingExportAfterImages(false);
          void executePrimaryAction(nextOpts, true);
        }
      } else {
        setMissingImages(stillMissing);
      }
    }
  }, [
    executePrimaryAction,
    markdownOpts,
    markdownText,
    missingDialogOpen,
    notify,
    pendingExportAfterImages,
    setMarkdownOpts,
    setMissingDialogOpen,
    setMissingImages,
    setPendingExportAfterImages,
    uiLocale,
  ]);

  return {
    handleBrowserFileDrop,
    handleLoadSampleMarkdown,
    triggerFileBrowser,
    handleBrowseImagesDir,
  };
}
