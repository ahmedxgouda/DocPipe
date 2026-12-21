import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { PageRangeValidation } from "@/interfaces/page-range-validation";
import type { DetectedFileKind } from "@/types/detected-file-kind";
import type { PipelinePreset } from "@/types/pipeline-preset";

export type { DetectedFileKind, PageRangeValidation };

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function getFileName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

export function getFileStem(path: string): string {
  const name = getFileName(path);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export function detectFileKind(fileNameOrPath: string): DetectedFileKind {
  const lower = fileNameOrPath.toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  if (lower.endsWith(".pdf")) return "pdf";
  if (
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".gif")
  ) {
    return "image";
  }
  return "unknown";
}

export function presetForFileKind(
  kind: DetectedFileKind,
  currentPreset: PipelinePreset
): PipelinePreset | null {
  switch (kind) {
    case "markdown":
      return currentPreset === "md-to-pdf" ? "md-to-pdf" : "full-flow";
    case "pdf":
      return "pdf-to-anki";
    case "image":
      return "images-to-anki";
    default:
      return null;
  }
}

/**
 * Client-side mirror of Rust's `parse_page_range` for instant live feedback.
 */
export function validatePageRange(
  expr: string,
  maxPages: number
): PageRangeValidation {
  if (maxPages <= 0) return { valid: true, pages: [] };
  const trimmed = expr.trim();
  if (!trimmed) {
    return {
      valid: true,
      pages: Array.from({ length: maxPages }, (_, i) => i + 1),
    };
  }

  const pageSet = new Set<number>();
  for (const rawPart of trimmed.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;

    if (part.includes("-")) {
      const pieces = part.split("-");
      if (pieces.length !== 2) {
        return { valid: false, pages: [], error: `Invalid range "${part}"` };
      }
      const start = Number(pieces[0].trim());
      const end = pieces[1].trim() === "" ? maxPages : Number(pieces[1].trim());
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < 1
      ) {
        return { valid: false, pages: [], error: `Invalid numbers in "${part}"` };
      }
      if (start > end) {
        return {
          valid: false,
          pages: [],
          error: `Start (${start}) > end (${end})`,
        };
      }
      for (let p = start; p <= Math.min(end, maxPages); p++) {
        pageSet.add(p);
      }
    } else {
      const page = Number(part);
      if (!Number.isInteger(page) || page < 1) {
        return { valid: false, pages: [], error: `Invalid page "${part}"` };
      }
      if (page <= maxPages) pageSet.add(page);
    }
  }

  const pages = Array.from(pageSet).sort((a, b) => a - b);
  if (pages.length === 0) {
    return {
      valid: false,
      pages: [],
      error: `No pages within 1–${maxPages}`,
    };
  }
  return { valid: true, pages };
}
