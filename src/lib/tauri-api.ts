import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { buildPreviewHtml, estimateMarkdownLayout } from "@/lib/markdown-preview";
import { isTauriRuntime } from "@/lib/utils";
import { DEFAULT_PREFERENCES } from "@/constants/pipeline";
import type { AnkiMetadata } from "@/interfaces/anki-metadata";
import type { AnkiOptions } from "@/interfaces/anki-options";
import type { AnkiPushSummary } from "@/interfaces/anki-push-summary";
import type { AnkiStatus } from "@/interfaces/anki-status";
import type { ApkgExportSummary } from "@/interfaces/apkg-export-summary";
import type { AppReleaseInfo } from "@/interfaces/app-release-info";
import type { CardSubmission } from "@/interfaces/card-submission";
import type { ImageOptions } from "@/interfaces/image-options";
import type { ImageReadyEvent } from "@/interfaces/image-ready-event";
import type { MarkdownLayoutMetrics } from "@/interfaces/markdown-layout-metrics";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { MarkdownPdfResult } from "@/interfaces/markdown-pdf-result";
import type { PageImage } from "@/interfaces/page-image";
import type { PdfMetadata } from "@/interfaces/pdf-metadata";
import type { PipelineCallControl } from "@/interfaces/pipeline-call-control";
import type { StageProgressEvent } from "@/interfaces/stage-progress-event";
import type { UserPreferences } from "@/interfaces/user-preferences";
import type { ImageTransformOp } from "@/types/image-transform-op";

export type { PipelineCallControl };

const PREFS_STORAGE_KEY = "docpipe.preferences.v1";

export class PipelineCancelledError extends Error {
  constructor(message = "Pipeline cancelled") {
    super(message);
    this.name = "PipelineCancelledError";
  }
}

export function isPipelineCancelledError(err: unknown): boolean {
  if (err instanceof PipelineCancelledError) return true;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  return String(err).includes("Pipeline cancelled");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new PipelineCancelledError();
  }
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new PipelineCancelledError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new PipelineCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function getAssetImageUrl(
  path: string,
  fallbackDataUrl: string,
  cacheKey?: string | number
): string {
  if (
    !isTauriRuntime() ||
    !path ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return fallbackDataUrl;
  }
  try {
    const assetUrl = convertFileSrc(path);
    if (cacheKey === undefined || cacheKey === "") {
      return assetUrl;
    }
    const sep = assetUrl.includes("?") ? "&" : "?";
    return `${assetUrl}${sep}v=${encodeURIComponent(String(cacheKey))}`;
  } catch {
    return fallbackDataUrl;
  }
}

export async function cancelPipeline(runId?: string | null): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      return await invoke<boolean>("cancel_pipeline", {
        runId: runId ?? null,
      });
    } catch {
      return false;
    }
  }
  return true;
}

/** Generate a crisp SVG data URL preview card when running in browser-only preview mode. */
function makeMockPageDataUrl(
  pageNumber: number,
  title: string,
  dark: boolean,
  rtl: boolean
): string {
  const bg = dark ? "#141820" : "#FFFFFF";
  const fg = dark ? "#EAE6DC" : "#18181B";
  const accent = rtl ? "#D4AF37" : "#6366F1";
  const sub = dark ? "#94A3B8" : "#64748B";
  const heading = rtl ? `الصفحة ${pageNumber} — ${title}` : `Page ${pageNumber} — ${title}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="760" viewBox="0 0 560 760">
    <rect width="560" height="760" rx="8" fill="${bg}"/>
    <rect x="28" y="28" width="504" height="4" rx="2" fill="${accent}"/>
    <text x="${rtl ? 520 : 40}" y="76" font-family="Inter, sans-serif" font-size="20" font-weight="700" fill="${fg}" text-anchor="${rtl ? "end" : "start"}">${heading.replace(/&/g, "&amp;")}</text>
    <rect x="40" y="106" width="480" height="84" rx="10" fill="${dark ? "#1B222C" : "#F8FAFC"}" stroke="${accent}" stroke-width="1.5"/>
    <rect x="58" y="128" width="320" height="10" rx="5" fill="${sub}" opacity="0.45"/>
    <rect x="58" y="150" width="420" height="10" rx="5" fill="${sub}" opacity="0.32"/>
    <rect x="40" y="220" width="460" height="10" rx="5" fill="${sub}" opacity="0.32"/>
    <rect x="40" y="244" width="410" height="10" rx="5" fill="${sub}" opacity="0.25"/>
    <rect x="40" y="268" width="440" height="10" rx="5" fill="${sub}" opacity="0.25"/>
    <rect x="40" y="316" width="480" height="180" rx="10" fill="${dark ? "#161B22" : "#F1F5F9"}"/>
    <rect x="64" y="346" width="180" height="12" rx="6" fill="${accent}" opacity="0.7"/>
    <rect x="64" y="376" width="420" height="10" rx="5" fill="${sub}" opacity="0.3"/>
    <rect x="64" y="400" width="380" height="10" rx="5" fill="${sub}" opacity="0.25"/>
    <rect x="64" y="424" width="400" height="10" rx="5" fill="${sub}" opacity="0.25"/>
    <text x="280" y="722" font-family="JetBrains Mono, monospace" font-size="14" fill="${sub}" text-anchor="middle">P.${String(pageNumber).padStart(2, "0")}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function subscribePipelineEvents(
  onProgress: (ev: StageProgressEvent) => void,
  onImageReady: (ev: ImageReadyEvent) => void,
  onFileDrop?: (paths: string[]) => void
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }

  const unlisteners: UnlistenFn[] = [];
  unlisteners.push(
    await listen<StageProgressEvent>("pipeline://stage-progress", (e) =>
      onProgress(e.payload)
    )
  );
  unlisteners.push(
    await listen<ImageReadyEvent>("pipeline://image-ready", (e) =>
      onImageReady(e.payload)
    )
  );
  if (onFileDrop) {
    unlisteners.push(
      await listen<{ paths?: string[] }>("tauri://drag-drop", (e) => {
        if (e.payload?.paths?.length) {
          onFileDrop(e.payload.paths);
        }
      })
    );
  }

  return () => {
    unlisteners.forEach((fn) => fn());
  };
}

export async function pickFilesDialog(
  kind: "markdown" | "pdf" | "images" | "cover" | "any"
): Promise<string[]> {
  if (!isTauriRuntime()) return [];

  const filters =
    kind === "markdown"
      ? [{ name: "Markdown", extensions: ["md", "markdown"] }]
      : kind === "pdf"
        ? [{ name: "PDF Document", extensions: ["pdf"] }]
        : kind === "images"
          ? [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }]
          : kind === "cover"
            ? [
                {
                  name: "Cover Images",
                  extensions: ["png", "jpg", "jpeg", "webp", "svg"],
                },
              ]
            : [
                {
                  name: "Supported Files",
                  extensions: ["md", "pdf", "png", "jpg", "jpeg", "webp"],
                },
              ];

  const selected = await open({
    multiple: kind === "images" || kind === "any",
    filters,
  });

  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function readImageDataUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith("data:image/")) return path;
  if (isTauriRuntime()) {
    try {
      return await invoke<string>("read_image_data_url", { path });
    } catch {
      return null;
    }
  }
  return null;
}

export async function pickSavePathDialog(
  defaultFileName: string,
  ext: "pdf" | "apkg"
): Promise<string | null> {
  if (!isTauriRuntime()) {
    return `/exports/${defaultFileName}`;
  }
  const selected = await save({
    defaultPath: defaultFileName,
    filters: [
      {
        name: ext === "pdf" ? "PDF Document" : "Anki Deck Package",
        extensions: [ext],
      },
    ],
  });
  return selected || null;
}

export async function pickDirectoryDialog(
  title?: string
): Promise<string | null> {
  if (!isTauriRuntime()) {
    const manual = window.prompt(
      title || "Enter path to the images directory:"
    );
    return manual?.trim() || null;
  }
  const selected = await open({
    directory: true,
    multiple: false,
    title: title || "Select Images Directory",
  });
  if (!selected) return null;
  return Array.isArray(selected) ? selected[0] ?? null : selected;
}

export async function checkMissingMarkdownImages(
  markdown: string,
  options: MarkdownOptions
): Promise<string[]> {
  if (isTauriRuntime()) {
    return invoke<string[]>("check_missing_markdown_images", {
      markdown,
      options,
    });
  }
  // Browser-preview lightweight detector
  if (options.imagesDir) return [];
  const found: string[] = [];
  const wikiRe = /!\[\[([^\]|]+?)(?:\|[^\]]*)?\]\]/g;
  const mdRe = /!\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/g;
  let m: RegExpExecArray | null;
  while ((m = wikiRe.exec(markdown)) !== null) {
    const name = m[1].trim();
    if (name && !found.includes(name)) found.push(name);
  }
  while ((m = mdRe.exec(markdown)) !== null) {
    const url = m[1].trim();
    if (
      url &&
      !url.startsWith("http://") &&
      !url.startsWith("https://") &&
      !url.startsWith("data:") &&
      !found.includes(url)
    ) {
      found.push(url);
    }
  }
  return found;
}

export async function checkAnkiConnection(url?: string): Promise<AnkiStatus> {
  if (isTauriRuntime()) {
    return invoke<AnkiStatus>("check_anki_connection", { url });
  }
  // In browser dev mode, try AnkiConnect directly and gracefully degrade to offline
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const resp = await fetch(url || "http://127.0.0.1:8765", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "version", version: 6 }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await resp.json();
    if (data?.result) {
      return {
        connected: true,
        version: data.result,
        deckCount: 3,
        error: null,
      };
    }
  } catch {
    // Offline fallback
  }
  return {
    connected: false,
    version: null,
    deckCount: 0,
    error: "AnkiConnect unreachable on 127.0.0.1:8765",
  };
}

export async function getAnkiMetadata(url?: string): Promise<AnkiMetadata> {
  if (isTauriRuntime()) {
    return invoke<AnkiMetadata>("get_anki_metadata", { url });
  }
  return {
    decks: ["Default", "Arabic::Grammar", "Study::Notes", "Medical::Anatomy"],
    models: ["Basic", "Basic (and reversed card)", "Cloze", "Image Occlusion"],
    modelFields: {
      Basic: ["Front", "Back"],
      "Basic (and reversed card)": ["Front", "Back"],
      Cloze: ["Text", "Back Extra"],
      "Image Occlusion": ["Occlusion", "Image", "Header", "Back Extra"],
    },
  };
}

export async function createAnkiDeck(
  deckName: string,
  url?: string
): Promise<number> {
  if (isTauriRuntime()) {
    return invoke<number>("create_anki_deck", { deckName, url });
  }
  return Date.now();
}

export async function readTextFile(path: string): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>("read_text_file", { path });
  }
  return "";
}

export async function measureMarkdownLayout(
  markdown: string,
  options: MarkdownOptions
): Promise<MarkdownLayoutMetrics> {
  if (isTauriRuntime()) {
    return invoke<MarkdownLayoutMetrics>("measure_markdown_layout", {
      markdown,
      options,
    });
  }
  return estimateMarkdownLayout(markdown, options);
}

export async function exportMarkdownToPdf(
  markdown: string,
  options: MarkdownOptions,
  outputPath?: string | null,
  control?: PipelineCallControl
): Promise<MarkdownPdfResult> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<MarkdownPdfResult>("export_markdown_to_pdf", {
      markdown,
      options,
      outputPath: outputPath ?? null,
      runId: control?.runId ?? null,
    });
  }
  await abortableDelay(550, control?.signal);
  throwIfAborted(control?.signal);
  const est = estimateMarkdownLayout(markdown, options);
  const pageCount = Math.max(1, est.pageCount);
  const frontMatterPages = est.frontMatterPages;
  return {
    pdfPath: outputPath || `/tmp/${options.title || "document"}.pdf`,
    pageCount,
    frontMatterPages,
    bodyStartPage: Math.min(pageCount, frontMatterPages + 1),
    tocEntryCount: est.tocPages.length,
    engineUsed: "preview-engine",
    htmlPreview: buildPreviewHtml(markdown, options, est.tocPages),
  };
}

export async function inspectPdfFile(
  pdfPath: string,
  control?: PipelineCallControl
): Promise<PdfMetadata> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<PdfMetadata>("inspect_pdf_file", {
      pdfPath,
      runId: control?.runId ?? null,
    });
  }
  return {
    path: pdfPath,
    fileName: pdfPath.split(/[\\/]/).pop() || "document.pdf",
    pageCount: 6,
    fileSizeBytes: 842_000,
    title: "Sample Study Document",
  };
}

export async function rasterizePdfPages(
  pdfPath: string,
  pageRange: string,
  options: ImageOptions,
  mockCallbacks?: {
    pageCount?: number;
    title?: string;
    dark?: boolean;
    rtl?: boolean;
    onProgress?: (ev: StageProgressEvent) => void;
    onImageReady?: (ev: ImageReadyEvent) => void;
  },
  control?: PipelineCallControl
): Promise<PageImage[]> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<PageImage[]>("rasterize_pdf_pages", {
      pdfPath,
      pageRange,
      options,
      runId: control?.runId ?? null,
    });
  }

  // Simulated streaming in browser preview
  const total = mockCallbacks?.pageCount ?? 4;
  const results: PageImage[] = [];
  for (let i = 0; i < total; i++) {
    throwIfAborted(control?.signal);
    const pageNum = i + 1;
    mockCallbacks?.onProgress?.({
      stage: "images",
      status: "running",
      current: i,
      total,
      percent: (i / total) * 100,
      message: `Rendering page ${pageNum} of ${total} (${options.dpi} DPI)...`,
    });
    await abortableDelay(220, control?.signal);
    throwIfAborted(control?.signal);
    const img: PageImage = {
      id: `mock-page-${pageNum}-${Date.now()}`,
      pageNumber: pageNum,
      name: `page_${String(pageNum).padStart(3, "0")}.${options.format}`,
      path: `${pdfPath}.pages/page_${pageNum}.${options.format}`,
      thumbnailDataUrl: makeMockPageDataUrl(
        pageNum,
        mockCallbacks?.title || "Study Sheet",
        mockCallbacks?.dark ?? false,
        mockCallbacks?.rtl ?? true
      ),
      width: options.dpi * 6,
      height: options.dpi * 8,
      sizeBytes: 145_000 + pageNum * 12_400,
      format: options.format,
      dpi: options.dpi,
      rotation: 0,
      cropped: false,
    };
    results.push(img);
    mockCallbacks?.onImageReady?.({ image: img, index: i, total });
  }
  throwIfAborted(control?.signal);
  mockCallbacks?.onProgress?.({
    stage: "images",
    status: "completed",
    current: total,
    total,
    percent: 100,
    message: `Rendered ${total} pages at ${options.dpi} DPI`,
  });
  return results;
}

export async function importImageFiles(
  paths: string[],
  control?: PipelineCallControl
): Promise<PageImage[]> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<PageImage[]>("import_image_files", {
      paths,
      runId: control?.runId ?? null,
    });
  }
  return [];
}

export async function transformImage(
  imagePath: string,
  operation: ImageTransformOp,
  control?: PipelineCallControl
): Promise<PageImage> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<PageImage>("transform_image", {
      imagePath,
      operation,
      runId: control?.runId ?? null,
    });
  }
  throw new Error("browser-local-transform");
}

export async function pushCardsToAnki(
  cards: CardSubmission[],
  options: AnkiOptions,
  url?: string,
  control?: PipelineCallControl
): Promise<AnkiPushSummary> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<AnkiPushSummary>("push_cards_to_anki", {
      cards,
      options,
      url,
      runId: control?.runId ?? null,
    });
  }
  await abortableDelay(600, control?.signal);
  throwIfAborted(control?.signal);
  return {
    added: cards.length,
    skippedDuplicates: 0,
    failed: 0,
    errors: [],
    deckName: options.deckName,
  };
}

export async function exportCardsToApkg(
  cards: CardSubmission[],
  options: AnkiOptions,
  outputPath: string,
  control?: PipelineCallControl
): Promise<ApkgExportSummary> {
  throwIfAborted(control?.signal);
  if (isTauriRuntime()) {
    return invoke<ApkgExportSummary>("export_cards_to_apkg", {
      cards,
      options,
      outputPath,
      runId: control?.runId ?? null,
    });
  }
  await abortableDelay(500, control?.signal);
  throwIfAborted(control?.signal);
  return {
    outputPath,
    cardCount: cards.length,
    sizeBytes: cards.length * 168_000,
    deckName: options.deckName,
  };
}

export async function getAppVersion(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      return await invoke<string>("get_app_version");
    } catch {
      return "0.3.0";
    }
  }
  return "0.3.0";
}

export async function checkLatestReleaseTag(): Promise<AppReleaseInfo> {
  if (isTauriRuntime()) {
    return invoke<AppReleaseInfo>("check_latest_release_tag");
  }
  const currentVersion = await getAppVersion();
  const resp = await fetch(
    "https://api.github.com/repos/ahmedxgouda/DocPipe/releases/latest",
    {
      headers: { Accept: "application/vnd.github+json" },
    }
  );
  if (!resp.ok) {
    throw new Error(`GitHub API returned HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as {
    tag_name: string;
    name?: string | null;
    body?: string | null;
    published_at?: string | null;
    html_url: string;
  };
  const latestVersion = data.tag_name.replace(/^v/i, "");
  return {
    currentVersion,
    latestVersion,
    latestTag: data.tag_name,
    hasUpdate: latestVersion !== currentVersion,
    releaseName: data.name || null,
    releaseNotes: data.body || null,
    publishedAt: data.published_at || null,
    releaseUrl: data.html_url,
  };
}

export async function loadUserPreferences(): Promise<UserPreferences> {
  if (isTauriRuntime()) {
    try {
      return await invoke<UserPreferences>("load_user_preferences");
    } catch {
      return DEFAULT_PREFERENCES;
    }
  }
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        ...DEFAULT_PREFERENCES,
        ...parsed,
        markdown: { ...DEFAULT_PREFERENCES.markdown, ...parsed.markdown },
        images: { ...DEFAULT_PREFERENCES.images, ...parsed.images },
        anki: {
          ...DEFAULT_PREFERENCES.anki,
          ...parsed.anki,
          fieldMapping: {
            ...DEFAULT_PREFERENCES.anki.fieldMapping,
            ...parsed.anki?.fieldMapping,
          },
        },
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PREFERENCES;
}

export async function saveUserPreferences(
  prefs: UserPreferences
): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await invoke("save_user_preferences", { prefs });
    } catch {
      // non-fatal
    }
    return;
  }
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
