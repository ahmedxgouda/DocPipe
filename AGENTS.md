# AGENTS.md — DocPipe

DocPipe is a composable desktop document pipeline built with **Tauri v2 (Rust)**, **React 19 + TypeScript**, **Tailwind CSS**, and **Radix UI / shadcn/ui**:

```text
[ Markdown ] ──▶ [ PDF ] ──▶ [ Images ] ──▶ [ Anki ]
```

All core document processing is **100% pure Rust** inside `docpipe-core` with **zero runtime CLI dependencies** (no `weasyprint`, `chromium`, `pdftoppm`, `pdfinfo`, or OS font dependencies).

---

## Repository Layout

- `index.html`, `vite.config.ts`, `src/index.css`, `tsconfig.json` — Vite + React + Tailwind CSS v4 (`@tailwindcss/vite`) configuration (`@/*` aliases `./src/*`).
- `docpipe-icon.svg` — App icon (imported in `HeaderPipelineBar.tsx` and linked in `index.html`).
- `.github/` — CI/CD and dependency automation:
  - `.github/workflows/release.yml` — Triggered on `release: [published]`; builds and uploads Tauri v2 installers for macOS (Apple Silicon & Intel), Linux (`ubuntu-22.04`), and Windows (`windows-latest`) using SHA-pinned actions.
  - `.github/dependabot.yml` — Daily Dependabot updates for npm, Cargo (`/src-tauri`), and GitHub Actions.
- `src/` — Frontend UI:
  - `src/App.tsx` — Top-level state, Tauri event subscriptions, pipeline run lifecycle & cancellation (`Esc` shortcut), orchestration, and debounced Typst layout measurement.
  - `src/components/HeaderPipelineBar.tsx` — Brand bar, interactive 4-stage pipeline flow, live progress + inline Cancel button, preset pills, locale (`EN`/`عربي`) & theme toggles.
  - `src/components/LeftSidebar.tsx` — Adaptive per-stage controls (Markdown, PDF, Images, Anki).
  - `src/components/CenterCanvas.tsx` — Split Markdown editor + live iframe preview, or rasterized page/image grid with lightbox.
  - `src/components/RightCardQueue.tsx` — Selected Anki cards rail and inline front/back caption editors.
  - `src/components/BottomStatusBar.tsx` — AnkiConnect live status, notifications, shortcut hints, and adaptive primary CTA / Cancel Pipeline button.
  - `src/components/ui/` — Reusable Radix/Tailwind primitives (`switch.tsx`, `button.tsx`, `input.tsx`, `select.tsx`, `slider.tsx`, `dialog.tsx`, etc.).
  - `src/lib/markdown-preview.ts` — Live HTML preview builder, theme CSS, sample Markdown, and content-aware fallback layout estimator.
  - `src/lib/tauri-api.ts` — Typed Tauri `invoke` / `listen` wrappers with `cancelPipeline`, `PipelineCallControl` (`runId` + `AbortSignal`), and browser-preview fallbacks.
  - `src/lib/i18n.ts` — Complete English (`en`) and Arabic (`ar`) UI translations.
  - `src/types/pipeline.ts` — Shared TypeScript interfaces mirroring `docpipe-core` serde types (camelCase).
- `src-tauri/` — Tauri v2 desktop shell:
  - `src-tauri/tauri.conf.json` — Tauri v2 app metadata, window settings, and cross-platform bundle targets & icons (`.png`, `.icns`, `.ico`).
  - `src-tauri/src/lib.rs` — Tauri builder, `PipelineCancelState` registration, and command registration (`tauri::generate_handler!`).
  - `src-tauri/src/commands.rs` — Async Tauri IPC commands (`cancel_pipeline`, `export_markdown_to_pdf`, `measure_markdown_layout`, `rasterize_pdf_pages`, `inspect_pdf_file`, `import_image_files`, `transform_image`, Anki commands, preferences), `PipelineCancelState` / `run_blocking_cancellable`, and streaming `pipeline://stage-progress` / `pipeline://image-ready` events.
- `src-tauri/crates/docpipe-core/` — Pure-Rust core engine:
  - `src/cancel.rs` — Cooperative `CancelToken` (`AtomicBool` + `tokio::sync::watch`) shared across sync and async stages.
  - `src/typst_engine.rs` — Embedded **Typst 0.15.1** + `typst-pdf` Markdown→PDF compiler, bundled fonts (`assets/fonts/`), 5 themes, nested list guides (`#dp_list`), cover/TOC pages, cancellation checkpoints, and `measure_markdown_layout`.
  - `src/markdown.rs` — Obsidian preprocessing (frontmatter, comments, callouts, `> [!quran]`, wikilinks, highlights, `VaultImageResolver`) and backend HTML preview generator.
  - `src/pdf.rs` — Pure-Rust PDF inspection & cancellable streaming rasterization via **hayro**.
  - `src/image_ops.rs` — Resize, rotate, whitespace auto-crop, PNG/WebP encoding, thumbnails.
  - `src/page_range.rs` — Page range parser (`"1-5, 8"`, blank = all) and natural filename sorting.
  - `src/anki_connect.rs` & `src/apkg.rs` — Cancellable AnkiConnect v6 HTTP client (SHA-1 media deduplication) and offline `.apkg` SQLite+ZIP exporter with partial-file cleanup.
  - `src/types.rs` — Shared serde models (`#[serde(rename_all = "camelCase")]`) and `PipelineError` (including `Cancelled`).

---

## Common Commands

```bash
# Frontend dependencies & checks
pnpm install
pnpm dev                # Vite dev server on :1420 (browser preview mode)
pnpm build              # tsc --noEmit && vite build
pnpm tauri dev          # Full native Tauri desktop app
pnpm tauri build        # Build native production bundles

# Rust core unit tests (fast, covers Markdown, Typst PDF, hayro, page ranges, apkg, cancellation)
cargo test --manifest-path src-tauri/crates/docpipe-core/Cargo.toml

# Full Tauri Rust compile check (including commands.rs & lib.rs)
cargo check --manifest-path src-tauri/Cargo.toml
```

> **Cargo lock note:** `src-tauri` and `src-tauri/crates/docpipe-core` share `src-tauri/target`. Run `cargo test` and `cargo check` sequentially rather than in parallel to avoid build-directory lock contention.

---

## Architecture & Coding Conventions

### 1. Keep PDF and Preview Styling in Sync
There are three places where document themes and typography are styled:
1. `src-tauri/crates/docpipe-core/src/typst_engine.rs` — Actual exported PDF (Typst).
2. `src-tauri/crates/docpipe-core/src/markdown.rs` — Backend HTML preview CSS.
3. `src/lib/markdown-preview.ts` — Live iframe preview CSS.

When updating themes, spacing, callouts, or list styles:
- Update all three consistently across all 5 themes (`ArabicBook`, `ArabicBookDark`, `AcademicClean`, `MinimalDark`, `CompactStudySheet`).
- Scope HTML list CSS under `.content ...` (`markdown.rs`) and `.page-sheet ...` (`markdown-preview.ts`) so `.toc-list` is never styled as a body bullet list.
- For PDF layout changes (especially Arabic RTL, nested bullets, or page breaks), you can rasterize rendered test PDFs to PNG via `docpipe_core::pdf::rasterize_pdf_streaming` (`hayro`) to visually inspect the exact output.

### 2. Accurate Front-Matter & TOC Page Detection
- Always measure `front_matter_pages` and TOC heading page numbers (`h2..h6`) from the **already-compiled full** Typst `PagedDocument` via `doc.introspector()` (`<docpipe-body-start>` label and `HeadingElem`). Never recompile with `include_body = false` to count front-matter pages, because an empty body produces an empty 1-page `#outline` and breaks multi-page TOC exclusion.
- Exported PDFs embed `docpipe-front-matter:<N>` in `doc.info_mut().keywords`; `pdf::inspect_pdf` parses this so PDFs re-opened directly in *PDF to Anki* also auto-exclude Cover and TOC pages.
- Frontend TOC preview page numbers and the Export PDF button page count come from the debounced `measure_markdown_layout` Tauri command, with `estimateMarkdownLayout` as fallback.

### 3. Bilingual RTL / Arabic GUI Rules
- The app supports live switching between `en` (`dir="ltr"`) and `ar` (`dir="rtl"` on `<html>`).
- Use logical Tailwind properties (`border-s`/`border-e`, `ms-*`/`me-*`, `ps-*`/`pe-*`, `text-start`) and explicit `ltr:` / `rtl:` variants for directional transforms (see `src/components/ui/switch.tsx`).
- Keep `html[dir="rtl"] #root` in `src/index.css` so `#root` never overrides RTL font rules with an English-first stack; use `Noto Sans Arabic` (weights `400–700`) for Arabic UI and zero out `letter-spacing` on `.tracking-*` in RTL so Arabic cursive joining stays intact.

### 4. Performance, Progress, Cancellation & Type Safety
- `tsconfig.json` enforces `strict`, `noUnusedLocals`, and `noUnusedParameters`.
- Avoid triggering full iframe preview re-renders on every keystroke in sidebar metadata inputs: `LeftSidebar.tsx` buffers `title` and `description` locally and commits on `onBlur` (or `Enter`).
- Long-running Rust commands should accept `run_id: Option<String>`, register a per-run `CancelToken` in `PipelineCancelState`, run blocking work via `run_blocking_cancellable` (or `tokio::select!` for async I/O), guard emitted `StageProgressEvent` / `ImageReadyEvent` callbacks with `!token.is_cancelled()`, and clean up any partial output files on `PipelineError::Cancelled`.
- Keep `src-tauri/crates/docpipe-core/src/types.rs` and `src/types/pipeline.ts` strictly aligned (`#[serde(rename_all = "camelCase")]`).
- Do not introduce external runtime CLI dependencies (keep everything embedded in Rust).
- Pin all GitHub Actions in `.github/workflows/` to full 40-character commit SHAs with `# vX.Y.Z` version comments so Dependabot can track and update them cleanly.
