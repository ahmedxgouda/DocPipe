import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BottomStatusBar } from "@/components/BottomStatusBar";
import { CenterCanvas } from "@/components/CenterCanvas";
import { HeaderPipelineBar } from "@/components/HeaderPipelineBar";
import { LeftSidebar } from "@/components/LeftSidebar";
import { MissingImagesDialog } from "@/components/MissingImagesDialog";
import { RightCardQueue } from "@/components/RightCardQueue";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { UiLocale } from "@/lib/i18n";
import {
  estimateMarkdownLayout,
  SAMPLE_ARABIC_MARKDOWN,
  SAMPLE_ENGLISH_MARKDOWN,
} from "@/lib/markdown-preview";
import {
  checkAnkiConnection,
  checkMissingMarkdownImages,
  createAnkiDeck,
  exportCardsToApkg,
  exportMarkdownToPdf,
  getAnkiMetadata,
  importImageFiles,
  inspectPdfFile,
  loadUserPreferences,
  measureMarkdownLayout,
  pickDirectoryDialog,
  pickFilesDialog,
  pickSavePathDialog,
  pushCardsToAnki,
  rasterizePdfPages,
  readTextFile,
  saveUserPreferences,
  subscribePipelineEvents,
  transformImage,
} from "@/lib/tauri-api";
import {
  detectFileKind,
  getFileStem,
  isTauriRuntime,
  presetForFileKind,
  validatePageRange,
} from "@/lib/utils";
import {
  DEFAULT_PREFERENCES,
  PRESET_DEFINITIONS,
  type AnkiMetadata,
  type AnkiOptions,
  type AnkiStatus,
  type CanvasItem,
  type CardSubmission,
  type ImageOptions,
  type ImageTransformOp,
  type MarkdownLayoutMetrics,
  type MarkdownOptions,
  type MarkdownPdfResult,
  type PageImage,
  type PdfMetadata,
  type PipelinePreset,
  type PipelineStage,
  type StageProgressEvent,
} from "@/types/pipeline";

function pageImageToCanvasItem(img: PageImage): CanvasItem {
  return {
    ...img,
    selected: true,
    frontText: "",
    backText: "",
    extraText: "",
  };
}

/** Client-side canvas fallback for rotate/crop in pure browser preview mode. */
async function transformDataUrlLocally(
  dataUrl: string,
  op: ImageTransformOp
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));

      if (op === "rotate90-cw" || op === "rotate90-ccw") {
        canvas.width = img.height;
        canvas.height = img.width;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(((op === "rotate90-cw" ? 90 : -90) * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
      } else {
        // Trim 6% margin around edges in browser preview
        const mx = Math.round(img.width * 0.06);
        const my = Math.round(img.height * 0.06);
        const cw = Math.max(32, img.width - mx * 2);
        const ch = Math.max(32, img.height - my * 2);
        canvas.width = cw;
        canvas.height = ch;
        ctx.drawImage(img, mx, my, cw, ch, 0, 0, cw, ch);
      }

      resolve({
        dataUrl: canvas.toDataURL("image/png"),
        width: canvas.width,
        height: canvas.height,
      });
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export function App() {
  // Persisted settings state
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [preset, setPreset] = useState<PipelinePreset>(
    DEFAULT_PREFERENCES.lastPreset
  );
  const [themeMode, setThemeMode] = useState<"dark" | "light">(
    DEFAULT_PREFERENCES.themeMode
  );
  const [uiLocale, setUiLocale] = useState<UiLocale>(
    DEFAULT_PREFERENCES.uiLocale
  );
  const [markdownOpts, setMarkdownOpts] = useState<MarkdownOptions>(
    DEFAULT_PREFERENCES.markdown
  );
  const [imageOpts, setImageOpts] = useState<ImageOptions>(
    DEFAULT_PREFERENCES.images
  );
  const [ankiOpts, setAnkiOpts] = useState<AnkiOptions>(
    DEFAULT_PREFERENCES.anki
  );
  const [ankiUrl, setAnkiUrl] = useState<string>(
    DEFAULT_PREFERENCES.ankiConnectUrl
  );

  // Workspace content state
  const [centerView, setCenterView] = useState<"split" | "grid">("split");
  const [markdownText, setMarkdownText] = useState<string>("");
  const [markdownFilePath, setMarkdownFilePath] = useState<string | null>(null);
  const [lastPdfResult, setLastPdfResult] = useState<MarkdownPdfResult | null>(
    null
  );
  const [layoutMetrics, setLayoutMetrics] =
    useState<MarkdownLayoutMetrics | null>(null);
  const layoutReqIdRef = useRef(0);
  const [pdfMeta, setPdfMeta] = useState<PdfMetadata | null>(null);
  const [pageRange, setPageRange] = useState<string>("");
  const [items, setItems] = useState<CanvasItem[]>([]);
  const [pendingSkeletonCount, setPendingSkeletonCount] = useState<number>(0);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  // Live AnkiConnect status & metadata
  const [ankiStatus, setAnkiStatus] = useState<AnkiStatus>({
    connected: false,
    version: null,
    deckCount: 0,
    error: null,
  });
  const [ankiMeta, setAnkiMeta] = useState<AnkiMetadata>({
    decks: ["Default", "Arabic::Grammar", "Study::Notes"],
    models: ["Basic", "Basic (and reversed card)", "Cloze"],
    modelFields: {
      Basic: ["Front", "Back"],
      "Basic (and reversed card)": ["Front", "Back"],
      Cloze: ["Text", "Back Extra"],
    },
  });

  // Pipeline execution & UI feedback state
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<StageProgressEvent | null>(null);
  const [completedStages, setCompletedStages] = useState<Set<PipelineStage>>(
    new Set()
  );
  const [statusBanner, setStatusBanner] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [missingImages, setMissingImages] = useState<string[]>([]);
  const [missingDialogOpen, setMissingDialogOpen] = useState(false);
  const [pendingExportAfterImages, setPendingExportAfterImages] =
    useState(false);

  const dragCounterRef = useRef(0);
  const activeStages = useMemo(
    () => new Set(PRESET_DEFINITIONS[preset].stages),
    [preset]
  );

  const notify = useCallback(
    (kind: "success" | "error" | "info", text: string) => {
      setStatusBanner({ kind, text });
    },
    []
  );

  // Auto-dismiss info/success banners after 6 seconds
  useEffect(() => {
    if (!statusBanner || statusBanner.kind === "error") return;
    const t = setTimeout(() => setStatusBanner(null), 6000);
    return () => clearTimeout(t);
  }, [statusBanner]);

  // Apply Dark / Light mode class and Arabic RTL / English LTR direction to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [themeMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.dir = uiLocale === "ar" ? "rtl" : "ltr";
    root.lang = uiLocale;
  }, [uiLocale]);

  // Load persisted user preferences on mount
  useEffect(() => {
    loadUserPreferences().then((prefs) => {
      setPreset(prefs.lastPreset);
      setThemeMode(prefs.themeMode);
      setUiLocale(prefs.uiLocale === "ar" ? "ar" : "en");
      setMarkdownOpts({
        ...DEFAULT_PREFERENCES.markdown,
        ...prefs.markdown,
      });
      setImageOpts(prefs.images);
      setAnkiOpts(prefs.anki);
      setAnkiUrl(prefs.ankiConnectUrl);
      setPrefsLoaded(true);
    });
  }, []);

  // Debounced preference save
  useEffect(() => {
    if (!prefsLoaded) return;
    const t = setTimeout(() => {
      saveUserPreferences({
        lastPreset: preset,
        themeMode,
        uiLocale,
        markdown: markdownOpts,
        images: imageOpts,
        anki: ankiOpts,
        ankiConnectUrl: ankiUrl,
      });
    }, 350);
    return () => clearTimeout(t);
  }, [
    prefsLoaded,
    preset,
    themeMode,
    uiLocale,
    markdownOpts,
    imageOpts,
    ankiOpts,
    ankiUrl,
  ]);

  // Check AnkiConnect & fetch live metadata
  const refreshAnki = useCallback(async () => {
    const status = await checkAnkiConnection(ankiUrl);
    setAnkiStatus(status);
    if (status.connected) {
      try {
        const meta = await getAnkiMetadata(ankiUrl);
        setAnkiMeta(meta);
      } catch {
        // keep cached metadata
      }
    }
  }, [ankiUrl]);

  useEffect(() => {
    refreshAnki();
    const interval = setInterval(refreshAnki, 15000);
    return () => clearInterval(interval);
  }, [refreshAnki]);

  // Rasterize a PDF into streaming thumbnails
  const runRasterizePdf = useCallback(
    async (
      targetPdfPath: string,
      rangeExpr: string,
      expectedCount: number,
      titleHint?: string
    ): Promise<CanvasItem[]> => {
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
          onProgress: (ev) => setProgress(ev),
          onImageReady: (ev) => {
            setItems((prev) => [...prev, pageImageToCanvasItem(ev.image)]);
            setPendingSkeletonCount((c) => Math.max(0, c - 1));
          },
        }
      );

      setPendingSkeletonCount(0);
      const canvasItems = rendered.map(pageImageToCanvasItem);
      setItems(canvasItems);
      setFocusedIndex(0);
      setCompletedStages((prev) => new Set(prev).add("images"));
      return canvasItems;
    },
    [imageOpts, markdownOpts.rtl, markdownOpts.theme, markdownOpts.title]
  );

  // Handle native file paths (from Tauri file dialog or OS drag-drop)
  const handleNativeFilePaths = useCallback(
    async (paths: string[]) => {
      if (!paths.length) return;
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

        // Automatically verify pasted images under md folder, ./images, imagesDir, or vault
        const missing = await checkMissingMarkdownImages(content, nextOpts);
        if (missing.length > 0) {
          setMissingImages(missing);
          setPendingExportAfterImages(false);
          setMissingDialogOpen(true);
        }
      } else if (firstKind === "pdf") {
        const pdfPath = paths[0];
        setIsRunning(true);
        try {
          const meta = await inspectPdfFile(pdfPath);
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
          await runRasterizePdf(pdfPath, bodyRange, bodyCount, meta.fileName);
          notify(
            "success",
            fmPages > 0
              ? `Loaded ${meta.fileName} (${bodyCount} body pages · ${fmPages} Cover/Index pages excluded from Anki)`
              : `Loaded ${meta.fileName} (${meta.pageCount} pages)`
          );
        } catch (err) {
          notify("error", String(err));
        } finally {
          setIsRunning(false);
          setPendingSkeletonCount(0);
        }
      } else if (firstKind === "image") {
        const imgPaths = paths.filter((p) => detectFileKind(p) === "image");
        setIsRunning(true);
        try {
          const imported = await importImageFiles(imgPaths);
          const next = imported.map(pageImageToCanvasItem);
          setItems((prev) => [...prev, ...next]);
          setCenterView("grid");
          notify("success", `Imported ${next.length} image(s)`);
        } catch (err) {
          notify("error", String(err));
        } finally {
          setIsRunning(false);
        }
      }
    },
    [markdownOpts, notify, preset, runRasterizePdf]
  );

  // Subscribe to Tauri v2 backend streaming events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    subscribePipelineEvents(
      (ev) => {
        setProgress(ev);
        if (ev.status === "completed") {
          setCompletedStages((prev) => new Set(prev).add(ev.stage));
        }
      },
      (ev) => {
        setItems((prev) => {
          if (prev.some((i) => i.id === ev.image.id)) return prev;
          return [...prev, pageImageToCanvasItem(ev.image)];
        });
        setPendingSkeletonCount((c) => Math.max(0, c - 1));
      },
      (droppedPaths) => {
        handleNativeFilePaths(droppedPaths);
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [handleNativeFilePaths]);

  // Handle browser FileList drag-and-drop (also works seamlessly in browser preview)
  const handleBrowserFileDrop = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      if (!files.length) return;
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
        setIsRunning(true);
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
          await runRasterizePdf(file.name, "", fakeMeta.pageCount, file.name);
          notify("success", `Auto-detected PDF: ${file.name}`);
        } finally {
          setIsRunning(false);
        }
      } else if (firstKind === "image") {
        const imgFiles = files.filter((f) => detectFileKind(f.name) === "image");
        const loaded: CanvasItem[] = [];
        for (let i = 0; i < imgFiles.length; i++) {
          const f = imgFiles[i];
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.readAsDataURL(f);
          });
          loaded.push({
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
          });
        }
        setItems((prev) => [...prev, ...loaded]);
        setCenterView("grid");
        notify("success", `Imported ${loaded.length} image(s)`);
      }
    },
    [items.length, notify, preset, runRasterizePdf]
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
          theme:
            prev.theme === "arabic-book-dark" || themeMode === "dark"
              ? "arabic-book"
              : "arabic-book",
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
    [activeStages, notify, themeMode]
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
      // Browser fallback <input type="file">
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
          handleBrowserFileDrop(input.files);
        }
      };
      input.click();
    },
    [handleBrowserFileDrop, handleNativeFilePaths]
  );

  // Transform a single image (rotate 90° or auto-crop margins)
  const handleTransformItem = useCallback(
    async (id: string, op: ImageTransformOp) => {
      const target = items.find((i) => i.id === id);
      if (!target) return;
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, transforming: true } : it))
      );

      try {
        if (isTauriRuntime()) {
          const updated = await transformImage(target.path, op);
          setItems((prev) =>
            prev.map((it) =>
              it.id === id
                ? {
                    ...it,
                    thumbnailDataUrl: updated.thumbnailDataUrl,
                    width: updated.width,
                    height: updated.height,
                    sizeBytes: updated.sizeBytes,
                    rotation: (it.rotation + updated.rotation) % 360,
                    cropped: it.cropped || updated.cropped,
                    transforming: false,
                  }
                : it
            )
          );
        } else {
          const local = await transformDataUrlLocally(
            target.thumbnailDataUrl,
            op
          );
          setItems((prev) =>
            prev.map((it) =>
              it.id === id
                ? {
                    ...it,
                    thumbnailDataUrl: local.dataUrl,
                    width: local.width,
                    height: local.height,
                    rotation:
                      op === "rotate90-cw"
                        ? (it.rotation + 90) % 360
                        : op === "rotate90-ccw"
                          ? (it.rotation + 270) % 360
                          : it.rotation,
                    cropped: it.cropped || op === "auto-crop-margins",
                    transforming: false,
                  }
                : it
            )
          );
        }
      } catch (err) {
        setItems((prev) =>
          prev.map((it) => (it.id === id ? { ...it, transforming: false } : it))
        );
        notify("error", `Transform failed: ${String(err)}`);
      }
    },
    [items, notify]
  );

  const handleTransformSelected = useCallback(
    async (op: ImageTransformOp) => {
      const selected = items.filter((i) => i.selected);
      for (const item of selected) {
        await handleTransformItem(item.id, op);
      }
    },
    [handleTransformItem, items]
  );

  // Continue from MD -> PDF directly into Images -> Anki (automatically skipping Cover & Index!)
  const handleContinueToImages = useCallback(async () => {
    if (!lastPdfResult) return;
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

    setIsRunning(true);
    try {
      await runRasterizePdf(
        lastPdfResult.pdfPath,
        bodyRange,
        bodyCount,
        markdownOpts.title
      );
      notify(
        "success",
        lastPdfResult.frontMatterPages > 0
          ? `Rendered ${bodyCount} body pages (${lastPdfResult.frontMatterPages} Cover/Index pages excluded from Anki)`
          : `Rendered ${bodyCount} pages ready for Anki`
      );
    } catch (err) {
      notify("error", String(err));
    } finally {
      setIsRunning(false);
    }
  }, [lastPdfResult, markdownOpts.title, notify, runRasterizePdf]);

  // Push or Export selected cards to Anki / .apkg
  const deliverCardsToAnki = useCallback(
    async (cardItems: CanvasItem[]) => {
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
        const summary = await pushCardsToAnki(submissions, ankiOpts, ankiUrl);
        setCompletedStages((prev) => new Set(prev).add("anki"));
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
        setProgress({
          stage: "anki",
          status: "running",
          current: 0,
          total: submissions.length,
          percent: 50,
          message: `Packaging ${submissions.length} cards into .apkg...`,
        });
        const summary = await exportCardsToApkg(submissions, ankiOpts, outPath);
        setCompletedStages((prev) => new Set(prev).add("anki"));
        notify(
          "success",
          `Exported ${summary.cardCount} cards to ${summary.outputPath}`
        );
      }
    },
    [ankiOpts, ankiStatus.connected, ankiUrl, notify]
  );

  // Execute the primary pipeline action (with optional override MarkdownOptions when resuming after picking imagesDir)
  const executePrimaryAction = useCallback(
    async (overrideMdOpts?: MarkdownOptions, skipImageCheck = false) => {
      if (isRunning) return;
      const effectiveMdOpts = overrideMdOpts ?? markdownOpts;

      // Before rendering Markdown -> PDF, check if any pasted images are unresolved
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
            setMissingImages(missing);
            setPendingExportAfterImages(true);
            setMissingDialogOpen(true);
            return;
          }
        } catch {
          // Non-fatal; proceed to render
        }
      }

      setIsRunning(true);
      setCompletedStages(new Set());
      setStatusBanner(null);

      try {
        if (preset === "md-to-pdf") {
          const defaultFile = `${effectiveMdOpts.title.replace(/\s+/g, "_") || "book"}.pdf`;
          const savePath = await pickSavePathDialog(defaultFile, "pdf");
          if (!savePath) return;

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
            savePath
          );
          setLastPdfResult(pdfRes);
          setCompletedStages(new Set(["markdown", "pdf"]));
          notify(
            "success",
            `Exported PDF (${pdfRes.pageCount} pages, ${pdfRes.tocEntryCount} index entries) → ${pdfRes.pdfPath}`
          );
        } else if (preset === "full-flow") {
          if (centerView === "grid" && items.length > 0) {
            await deliverCardsToAnki(items);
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
            null
          );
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
            effectiveMdOpts.title
          );

          await deliverCardsToAnki(renderedItems);
        } else {
          await deliverCardsToAnki(items);
        }
      } catch (err) {
        notify("error", String(err));
      } finally {
        setIsRunning(false);
        setProgress(null);
      }
    },
    [
      centerView,
      deliverCardsToAnki,
      isRunning,
      items,
      markdownOpts,
      markdownText,
      notify,
      preset,
      runRasterizePdf,
    ]
  );

  const handleRunPrimaryAction = useCallback(() => {
    void executePrimaryAction();
  }, [executePrimaryAction]);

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
    uiLocale,
  ]);

  // Manual re-rasterization when user changes page range or DPI on an existing PDF
  const handleRasterizeNow = useCallback(async () => {
    if (!pdfMeta || isRunning) return;
    const check = validatePageRange(pageRange, pdfMeta.pageCount);
    if (!check.valid) return;
    setIsRunning(true);
    try {
      await runRasterizePdf(
        pdfMeta.path,
        pageRange,
        check.pages.length,
        pdfMeta.fileName
      );
      notify("success", `Re-rendered ${check.pages.length} page(s) at ${imageOpts.dpi} DPI`);
    } catch (err) {
      notify("error", String(err));
    } finally {
      setIsRunning(false);
    }
  }, [imageOpts.dpi, isRunning, notify, pageRange, pdfMeta, runRasterizePdf]);

  // Global keyboard shortcuts: Space, Arrow keys, Ctrl+Enter, Alt+1..4, ?
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      // Ctrl/Cmd + Enter always runs the pipeline
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleRunPrimaryAction();
        return;
      }

      if (isEditable) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (e.altKey) {
        if (e.key === "1") setPreset("full-flow");
        if (e.key === "2") setPreset("pdf-to-anki");
        if (e.key === "3") setPreset("images-to-anki");
        if (e.key === "4") setPreset("md-to-pdf");
        return;
      }

      if (items.length === 0) return;

      if (e.key === " ") {
        e.preventDefault();
        const focused = items[focusedIndex];
        if (focused) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === focused.id ? { ...it, selected: !it.selected } : it
            )
          );
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setFocusedIndex((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFocusedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex((i) => Math.min(items.length - 1, i + 3));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((i) => Math.max(0, i - 3));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusedIndex, handleRunPrimaryAction, items]);

  const selectedCardCount = useMemo(
    () => items.filter((i) => i.selected).length,
    [items]
  );

  // Measure exact PDF page count and TOC entry page numbers via Typst layout engine (debounced)
  useEffect(() => {
    if (!activeStages.has("markdown") || !markdownText.trim()) {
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
  }, [activeStages, markdownOpts, markdownText]);

  const fallbackLayoutMetrics = useMemo(
    () => estimateMarkdownLayout(markdownText, markdownOpts),
    [markdownOpts, markdownText]
  );

  const estimatedMdPages = useMemo(() => {
    if (!markdownText.trim()) return 0;
    return layoutMetrics?.pageCount ?? fallbackLayoutMetrics.pageCount;
  }, [fallbackLayoutMetrics.pageCount, layoutMetrics?.pageCount, markdownText]);

  const canRun = useMemo(() => {
    if (preset === "md-to-pdf") return markdownText.trim().length > 0;
    if (preset === "full-flow") {
      return markdownText.trim().length > 0 || selectedCardCount > 0;
    }
    return selectedCardCount > 0;
  }, [markdownText, preset, selectedCardCount]);

  return (
    <TooltipProvider delayDuration={250}>
      <div
        className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground"
        onDragEnter={(e) => {
          e.preventDefault();
          dragCounterRef.current += 1;
          setIsDraggingOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          dragCounterRef.current -= 1;
          if (dragCounterRef.current <= 0) {
            dragCounterRef.current = 0;
            setIsDraggingOver(false);
          }
        }}
        onDrop={() => {
          dragCounterRef.current = 0;
          setIsDraggingOver(false);
        }}
      >
        {/* Top Header: Unified Interactive Pipeline Bar + 4 Preset Pills */}
        <HeaderPipelineBar
          preset={preset}
          onSelectPreset={(next) => {
            setPreset(next);
            if (next === "md-to-pdf") setCenterView("split");
            if (next === "pdf-to-anki" || next === "images-to-anki") {
              setCenterView("grid");
            }
          }}
          themeMode={themeMode}
          onToggleTheme={() =>
            setThemeMode((m) => (m === "dark" ? "light" : "dark"))
          }
          uiLocale={uiLocale}
          onToggleLocale={() =>
            setUiLocale((l) => (l === "ar" ? "en" : "ar"))
          }
          isRunning={isRunning}
          progress={progress}
          completedStages={completedStages}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        {/* 3-Panel Workbench */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Sidebar (~25%): Adaptive Stage Controls */}
          <LeftSidebar
            preset={preset}
            uiLocale={uiLocale}
            markdownFilePath={markdownFilePath}
            markdownOpts={markdownOpts}
            onMarkdownOptsChange={setMarkdownOpts}
            onBrowseMarkdown={() => triggerFileBrowser("markdown")}
            onBrowseImagesDir={handleBrowseImagesDir}
            onLoadSampleMarkdown={handleLoadSampleMarkdown}
            pdfMeta={pdfMeta}
            pageRange={pageRange}
            onPageRangeChange={setPageRange}
            onBrowsePdf={() => triggerFileBrowser("pdf")}
            onRasterizeNow={handleRasterizeNow}
            imageOpts={imageOpts}
            onImageOptsChange={setImageOpts}
            onBrowseImages={() => triggerFileBrowser("images")}
            ankiOpts={ankiOpts}
            onAnkiOptsChange={setAnkiOpts}
            ankiMeta={ankiMeta}
            ankiConnected={ankiStatus.connected}
            onRefreshAnki={refreshAnki}
            onCreateDeck={async (name) => {
              if (ankiStatus.connected) {
                await createAnkiDeck(name, ankiUrl);
              }
              setAnkiMeta((prev) => ({
                ...prev,
                decks: Array.from(new Set([...prev.decks, name])).sort(),
              }));
            }}
            isRunning={isRunning}
          />

          {/* Center Canvas (~55%): Live Split-View or Streaming Page/Image Grid */}
          <CenterCanvas
            preset={preset}
            uiLocale={uiLocale}
            centerView={centerView}
            onCenterViewChange={setCenterView}
            markdownText={markdownText}
            onMarkdownTextChange={setMarkdownText}
            markdownOpts={markdownOpts}
            tocPages={layoutMetrics?.tocPages}
            lastPdfResult={lastPdfResult}
            onContinueToImages={handleContinueToImages}
            pdfMeta={pdfMeta}
            items={items}
            pendingSkeletonCount={pendingSkeletonCount}
            focusedIndex={focusedIndex}
            onFocusIndex={setFocusedIndex}
            onToggleSelect={(id) =>
              setItems((prev) =>
                prev.map((it) =>
                  it.id === id ? { ...it, selected: !it.selected } : it
                )
              )
            }
            onSelectAll={(selected) =>
              setItems((prev) => prev.map((it) => ({ ...it, selected })))
            }
            onInvertSelection={() =>
              setItems((prev) =>
                prev.map((it) => ({ ...it, selected: !it.selected }))
              )
            }
            onRemoveItem={(id) =>
              setItems((prev) => prev.filter((it) => it.id !== id))
            }
            onClearItems={() => {
              setItems([]);
              setPdfMeta(null);
            }}
            onTransformItem={handleTransformItem}
            onTransformSelected={handleTransformSelected}
            isDraggingOver={isDraggingOver}
            onFileDropBrowser={handleBrowserFileDrop}
            onBrowseAny={() => triggerFileBrowser("any")}
            onLoadSampleMarkdown={handleLoadSampleMarkdown}
            isRunning={isRunning}
          />

          {/* Right Rail (~20%): Compact Anki Card Queue (hidden when Anki stage inactive) */}
          <RightCardQueue
            visible={activeStages.has("anki")}
            uiLocale={uiLocale}
            items={items}
            ankiOpts={ankiOpts}
            excludedFrontMatterPages={
              lastPdfResult?.frontMatterPages ?? pdfMeta?.frontMatterPages ?? 0
            }
            focusedIndex={focusedIndex}
            onFocusItem={(id) => {
              const idx = items.findIndex((i) => i.id === id);
              if (idx >= 0) setFocusedIndex(idx);
            }}
            onExcludeItem={(id) =>
              setItems((prev) =>
                prev.map((it) =>
                  it.id === id ? { ...it, selected: false } : it
                )
              )
            }
            onUpdateCardText={(id, field, value) =>
              setItems((prev) =>
                prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
              )
            }
          />
        </div>

        {/* Bottom Status Bar */}
        <BottomStatusBar
          preset={preset}
          uiLocale={uiLocale}
          ankiStatus={ankiStatus}
          onRefreshAnki={refreshAnki}
          selectedCardCount={selectedCardCount}
          estimatedMdPages={estimatedMdPages}
          isRunning={isRunning}
          canRun={canRun}
          statusBanner={statusBanner}
          onRunPrimaryAction={handleRunPrimaryAction}
        />

        {/* Keyboard Shortcuts Dialog */}
        <ShortcutsDialog
          open={shortcutsOpen}
          uiLocale={uiLocale}
          onOpenChange={setShortcutsOpen}
        />

        {/* Missing Pasted Images Folder Prompt */}
        <MissingImagesDialog
          open={missingDialogOpen}
          uiLocale={uiLocale}
          missingImages={missingImages}
          onSelectFolder={handleBrowseImagesDir}
          onContinueAnyway={() => {
            setMissingDialogOpen(false);
            if (pendingExportAfterImages) {
              setPendingExportAfterImages(false);
              void executePrimaryAction(undefined, true);
            }
          }}
          onOpenChange={(open) => {
            setMissingDialogOpen(open);
            if (!open) setPendingExportAfterImages(false);
          }}
        />
      </div>
    </TooltipProvider>
  );
}

export default App;
