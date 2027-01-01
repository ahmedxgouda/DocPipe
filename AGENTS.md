# AGENTS.md — DocPipe

DocPipe is a composable desktop document pipeline built with **Tauri v2 (Rust)**, **React 19 + TypeScript**, **Tailwind CSS**, and **Radix UI / shadcn/ui**:

```text
[ Markdown ] ──▶ [ PDF ] ──▶ [ Images ] ──▶ [ Anki ]
```

All core document processing is **100% pure Rust** inside `docpipe-core` with **zero runtime CLI dependencies** (no `weasyprint`, `chromium`, `pdftoppm`, `pdfinfo`, or OS font dependencies).

---

## Repository Layout

- `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` — Frontend manifest (pinning `"packageManager": "pnpm@10.33.3"` for Corepack, CI, and Dependabot), workspace-level pnpm `overrides`, and lockfile.
- `index.html`, `vite.config.ts`, `src/index.css`, `tsconfig.json` — Vite + React + Tailwind CSS v4 (`@tailwindcss/vite`) configuration (`@/*` aliases `./src/*`).
- `.prettierrc.json`, `.prettierignore`, `eslint.config.js`, `jest.config.mjs` — Prettier formatting, ESLint flat config (with TypeScript 6 side-by-side API for `typescript-eslint` while `tsc` runs TypeScript 7), and Jest + `@swc/jest` jsdom unit test configuration.
- `tests/` — Frontend Jest unit tests (mirroring `src/lib/` and `src/constants/`).
- `docpipe-icon.svg` — App icon (imported in `HeaderPipelineBar.tsx` and linked in `index.html`).
- `.agents/skills/` — Workspace architecture & workflow skills:
  - `.agents/skills/frontend-architecture/SKILL.md` — Frontend modularity rules (identity components, per-view splitting, domain hooks, per-file `src/types/` and `src/interfaces/`).
  - `.agents/skills/rust-architecture/SKILL.md` — Rust modularity rules (domain-split `docpipe-core` & Tauri `commands/`, data-driven `ThemeSpec` themes, cooperative `CancelToken` cancellation, serde alignment).
  - `.agents/skills/ci-workflows/SKILL.md` — GitHub Actions design rules (reusable `workflow_call` workflows, DRY composite actions in `.github/actions/`, 40-char SHA pinning, least-privilege permissions, and merge-queue compatibility).
  - `.agents/skills/update-version/SKILL.md` — Synchronized SemVer version bump checklist across all manifests, frontend fallbacks, `Cargo.lock`, verification, and GitHub Release tagging.
- `.github/` — CI/CD and dependency automation:
  - `.github/actions/setup-node/action.yml` — Composite action setting up pnpm, Node.js (with pnpm cache), and frozen frontend dependency install.
  - `.github/actions/setup-rust/action.yml` — Composite action installing Linux Tauri system libraries, Rust toolchain/components/targets, Cargo build cache, and optional `dist/` placeholder.
  - `.github/workflows/checks.yml` — Reusable Checks workflow (`workflow_call` & `workflow_dispatch`) running JS checks (Prettier, ESLint, TypeScript typecheck, Vite build) and Rust checks (`cargo fmt --check`, `cargo clippy -D warnings`, `cargo check --workspace`).
  - `.github/workflows/tests.yml` — Triggered on `push` (`main`), `pull_request`, and `merge_group`; runs `checks.yml` first, then executes JS (`pnpm test --ci`) and Rust (`cargo test --workspace`) test jobs depending on checks.
  - `.github/workflows/release.yml` — Triggered on `release: [published]`; builds and uploads Tauri v2 installers for macOS (Apple Silicon & Intel), Linux (`ubuntu-22.04`), and Windows (`windows-latest`) using SHA-pinned actions.
  - `.github/dependabot.yml` — Daily Dependabot updates for npm, Cargo (`/src-tauri`), and GitHub Actions.
- `src/` — Frontend UI:
  - `src/App.tsx` — Slim root composition mounting `PipelineProvider` and the workbench identity components.
  - `src/context/PipelineContext.tsx` — Coordinates domain hooks into a unified `PipelineProvider` and `usePipeline` hook.
  - `src/hooks/` — Reusable domain hooks:
    - `useUserPreferences.ts` — Persisted preferences, active stages, and `<html class="dark" dir="...">` sync.
    - `useAnkiConnection.ts` — Live AnkiConnect polling, metadata, and deck creation.
    - `usePipelineExecution.ts` — Per-run `runId` + `AbortController` cancellation, progress, and status banner notifications.
    - `useMarkdownLayout.ts` — Debounced Typst layout measurement (`measure_markdown_layout`) with fallback estimation.
    - `useCustomCoverPreview.ts` — Resolves custom cover paths or data URLs into preview-safe `data:` URIs.
    - `useCanvasItems.ts` — Selection state, card caption edits, and single/batch image transforms.
    - `usePipelineActions.ts` — PDF rasterization, MD→PDF→Anki orchestration, and AnkiConnect / `.apkg` delivery.
    - `useFileIngestion.ts` — Native/browser file drop, file dialogs, sample Markdown loaders, and Tauri backend event subscriptions.
    - `useKeyboardShortcuts.ts` — Global shortcuts (`Ctrl+Enter`, `Esc`, `?`, `Alt+1–4`, `Space`, arrow keys).
    - `usePanelLayout.ts` — Persisted (`localStorage`) resizable widths/ratios for Settings sidebar, Markdown/PDF split view, and Right Card Queue.
    - `useAppUpdater.ts` — Checks for newer GitHub release tags and installs signed updates via `@tauri-apps/plugin-updater` + `@tauri-apps/plugin-process`.
  - `src/components/workbench/` — Single-responsibility identity components connecting `PipelineContext` to layout regions (`WorkbenchShell`, `WorkbenchHeader`, `WorkbenchMain`, `WorkbenchSidebar`, `WorkbenchCanvas`, `WorkbenchCardQueue`, `WorkbenchFooter`, `WorkbenchDialogs`).
  - `src/components/HeaderPipelineBar.tsx` — Brand bar, interactive 4-stage pipeline flow, live progress + inline Cancel button, preset pills, locale (`EN`/`عربي`) & theme toggles.
  - `src/components/LeftSidebar.tsx` & `src/components/CoverSettingsCard.tsx` — Adaptive per-stage controls (Markdown, PDF, Images, Anki) and built-in/custom cover image controls.
  - `src/components/CenterCanvas.tsx` & `src/components/canvas/` — Canvas orchestrator delegating each view and overlay to dedicated components (`CanvasEmptyView`, `MarkdownSplitView`, `PagesGridView`, `CanvasPageCard`, `CanvasGridActionBar`, `CanvasToolbar`, `CanvasDropOverlay`, `CanvasLightboxDialog`).
  - `src/components/RightCardQueue.tsx` — Selected Anki cards rail and inline front/back caption editors.
  - `src/components/BottomStatusBar.tsx` — AnkiConnect live status, notifications, shortcut hints, and adaptive primary CTA / Cancel Pipeline button.
  - `src/components/ui/` — Reusable Radix/Tailwind primitives (`switch.tsx`, `button.tsx`, `input.tsx`, `select.tsx`, `slider.tsx`, `dialog.tsx`, `resize-handle.tsx`, etc.).
  - `src/lib/markdown-preview.ts` & `src/lib/islamic-cover-svg.ts` — Live HTML preview builder, theme CSS, vector Islamic cover ornaments, sample Markdown, and content-aware fallback layout estimator.
  - `src/lib/canvas-items.ts` — `pageImageToCanvasItem` mapper and browser-preview canvas transform fallback.
  - `src/lib/tauri-api.ts` — Typed Tauri `invoke` / `listen` wrappers with `cancelPipeline`, `PipelineCallControl` (`runId` + `AbortSignal`), and browser-preview fallbacks.
  - `src/lib/i18n.ts` — Complete English (`en`) and Arabic (`ar`) UI translations.
  - `src/constants/` — Runtime constants (`pipeline.ts` for `PIPELINE_STAGES`, `PRESET_DEFINITIONS`, `PDF_THEMES`, `DEFAULT_PREFERENCES`; `layout.ts` for default/min/max resizable panel dimensions).
  - `src/types/` — Strictly `type` aliases, **one type per kebab-case file** (barrel in `src/types/index.ts`).
  - `src/interfaces/` — Strictly `interface` declarations, **one interface per kebab-case file**: domain models at root (`src/interfaces/*.ts`), component props in `src/interfaces/props/`, hook option/dependency interfaces in `src/interfaces/hooks/` (barrel in `src/interfaces/index.ts`).
- `src-tauri/` — Tauri v2 desktop shell:
  - `src-tauri/tauri.conf.json` — Tauri v2 app metadata, window settings, and cross-platform bundle targets & icons (`.png`, `.icns`, `.ico`).
  - `src-tauri/src/lib.rs` — Tauri builder, `PipelineCancelState` registration, and command registration (`tauri::generate_handler!`).
  - `src-tauri/src/commands/` — Modular async Tauri IPC commands split by domain:
    - `cancel_state.rs` — `PipelineCancelState`, `run_blocking_cancellable`, `cancel_pipeline`, session dir helpers, and `pipeline://stage-progress` / `pipeline://image-ready` constants.
    - `markdown.rs` — `read_text_file`, `render_markdown_preview`, `check_missing_markdown_images`, `measure_markdown_layout`, and `export_markdown_to_pdf` (with smooth phase progress ticker).
    - `pdf.rs` — `inspect_pdf_file` and `rasterize_pdf_pages`.
    - `images.rs` — `import_image_files`, `transform_image`, and `read_image_data_url`.
    - `anki.rs` — `check_anki_connection`, `get_anki_metadata`, `create_anki_deck`, `push_cards_to_anki`, and `export_cards_to_apkg`.
    - `preferences.rs` — `load_user_preferences` and `save_user_preferences`.
    - `updater.rs` — `get_app_version` and `check_latest_release_tag` (GitHub releases/tags semver check alongside `tauri-plugin-updater`).
- `src-tauri/crates/docpipe-core/` — Pure-Rust core engine:
  - `src/cancel.rs` — Cooperative `CancelToken` (`AtomicBool` + `tokio::sync::watch`) shared across sync and async stages.
  - `src/themes/` — Modular PDF theme system (`spec.rs` with `ThemeSpec`/`ThemeColors`/`ThemeTypography`/`ThemeLayout`, `islamic_cover.rs` for vector Islamic cover ornaments & custom cover loading, one file per theme: `arabic_book.rs`, `arabic_book_dark.rs`, `arabic_parchment.rs`, `arabic_andalus.rs`, `arabic_crimson.rs`, `arabic_midnight.rs`, `arabic_olive_dark.rs`, `academic_clean.rs`, `editorial_serif.rs`, `sepia_reader.rs`, `forest_sage.rs`, `minimal_dark.rs`, `nord_slate.rs`, `obsidian_amber.rs`, `compact_study_sheet.rs`, and `resolve_theme` registry in `mod.rs`).
  - `src/typst_engine/` — Embedded **Typst 0.15.1** + `typst-pdf` Markdown→PDF compiler (`mod.rs`, `world.rs`, `template.rs`, `markdown_converter.rs`, `markup.rs`, `layout.rs`, `tests.rs`).
  - `src/markdown/` — Obsidian & HTML preview pipeline (`obsidian.rs`, `image_resolver.rs`, `toc.rs`, `theme_css.rs` driven by `themes::resolve_theme`, `html_compiler.rs`, `mod.rs`, `tests.rs`).
  - `src/pdf/` — Pure-Rust PDF inspection (`inspect.rs`) & cancellable streaming rasterization via **hayro** (`rasterize.rs`, `tests.rs`).
  - `src/image_ops/` — Thumbnail & processed image encoding/loading (`encode.rs`) and rotation/whitespace auto-crop transforms (`transform.rs`).
  - `src/page_range.rs` — Page range parser (`"1-5, 8"`, blank = all) and natural filename sorting.
  - `src/anki_connect/` — Cancellable AnkiConnect v6 HTTP client (`client.rs`), batch/fallback card push (`push.rs`), and SHA-1 content-addressed media + field builder (`note_builder.rs`).
  - `src/apkg/` — Offline `.apkg` exporter split into SQLite schema/JSON metadata (`schema.rs`), `collection.anki2` builder (`database.rs`), and cancellable ZIP packager with partial-file cleanup (`archive.rs`, `tests.rs`).
  - `src/types/` — Shared serde models (`#[serde(rename_all = "camelCase")]`) split by domain (`error.rs`, `pipeline.rs`, `markdown.rs`, `image.rs`, `anki.rs`, `updater.rs`, re-exported from `mod.rs`).
  - `src/updater.rs` — SemVer comparator (`is_newer_version`) and GitHub Releases / Tags checker (`check_github_latest_tag`).

---

## Common Commands

```bash
# Frontend dependencies, checks & tests
pnpm install
pnpm dev                # Vite dev server on :1420 (browser preview mode)
pnpm format             # Format frontend & config files with Prettier
pnpm format:check       # Verify Prettier formatting
pnpm lint               # ESLint check (--max-warnings 0)
pnpm typecheck          # tsc --noEmit
pnpm test               # Jest unit test suite
pnpm build              # tsc --noEmit && vite build
pnpm tauri dev          # Full native Tauri desktop app
pnpm tauri build        # Build native production bundles

# Rust formatting, lints, checks & unit tests (run sequentially; shared target dir)
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --workspace
cargo check --manifest-path src-tauri/Cargo.toml --workspace
```

> **Cargo lock note:** `src-tauri` and `src-tauri/crates/docpipe-core` share `src-tauri/target`. Run `cargo test` and `cargo check` sequentially rather than in parallel to avoid build-directory lock contention.
>
> **Node / `pnpm` PATH note:** In non-login shells, version-manager shims (such as `fnm` multishells under `/run/user/...`) may not be on `PATH`. If `pnpm` or `node` is not found, prepend `$HOME/.local/share/fnm/aliases/default/bin` to `PATH` (e.g., `PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH" pnpm build`) so frontend checks run directly without needing a login shell; otherwise run via a login shell (`bash -lc 'pnpm build'`).

---

## Architecture & Coding Conventions

### 1. Keep PDF and Preview Styling in Sync
There are three places where document themes and typography are styled:
1. `src-tauri/crates/docpipe-core/src/themes/` & `src-tauri/crates/docpipe-core/src/typst_engine/template.rs` — Actual exported PDF themes & Typst layout (add a new PDF theme by creating `src/themes/<theme>.rs` with `pub const THEME: ThemeSpec` and registering it in `src/themes/mod.rs`).
2. `src-tauri/crates/docpipe-core/src/markdown/theme_css.rs` — Backend HTML preview CSS (reads directly from `themes::resolve_theme`).
3. `src/lib/markdown-preview.ts` — Live iframe preview CSS.

When updating themes, spacing, callouts, or list styles:
- Update all three consistently across all 15 built-in themes (7 Arabic RTL themes + 8 Latin/English LTR themes: `AcademicClean`, `EditorialSerif`, `SepiaReader`, `ForestSage`, `MinimalDark`, `NordSlate`, `ObsidianAmber`, `CompactStudySheet`).
- Scope HTML list CSS under `.content ...` (`markdown/theme_css.rs`) and `.page-sheet ...` (`markdown-preview.ts`) so `.toc-list` is never styled as a body bullet list.
- For PDF layout changes (especially Arabic RTL, nested bullets, or page breaks), you can rasterize rendered test PDFs to PNG via `docpipe_core::pdf::rasterize_pdf_streaming` (`hayro`) to visually inspect the exact output.

### 2. Accurate Front-Matter & TOC Page Detection
- Always measure `front_matter_pages` and TOC heading page numbers (`h2..h6`) from the **already-compiled full** Typst `PagedDocument` via `doc.introspector()` (`<docpipe-body-start>` label and `HeadingElem`). Never recompile with `include_body = false` to count front-matter pages, because an empty body produces an empty 1-page `#outline` and breaks multi-page TOC exclusion.
- Exported PDFs embed `docpipe-front-matter:<N>` in `doc.info_mut().keywords`; `pdf::inspect_pdf` parses this so PDFs re-opened directly in *PDF to Anki* also auto-exclude Cover and TOC pages.
- Frontend TOC preview page numbers and the Export PDF button page count come from the debounced `measure_markdown_layout` Tauri command, with `estimateMarkdownLayout` as fallback.

### 3. Bilingual RTL / Arabic GUI Rules
- The app supports live switching between `en` (`dir="ltr"`) and `ar` (`dir="rtl"` on `<html>`).
- Use logical Tailwind properties (`border-s`/`border-e`, `ms-*`/`me-*`, `ps-*`/`pe-*`, `text-start`) and explicit `ltr:` / `rtl:` variants for directional transforms (see `src/components/ui/switch.tsx`).
- Keep `html[dir="rtl"] #root` in `src/index.css` so `#root` never overrides RTL font rules with an English-first stack; use `Noto Sans Arabic` (weights `400–700`) for Arabic UI and zero out `letter-spacing` on `.tracking-*` in RTL so Arabic cursive joining stays intact.

### 4. Frontend Modularity, Types & Interfaces
Follow the workspace skill [`.agents/skills/frontend-architecture/SKILL.md`](.agents/skills/frontend-architecture/SKILL.md) whenever adding or refactoring frontend code:
- **Identity & Per-View Components**: Keep `App.tsx` and container components (such as `CenterCanvas.tsx`) as thin orchestrators. Give each distinct UI region, view mode, overlay, or modal its own focused component (e.g., `src/components/workbench/*`, `src/components/canvas/*`).
- **Domain Hooks & Context**: Place stateful business logic in focused hooks under `src/hooks/` and compose cross-panel state in `src/context/PipelineContext.tsx` rather than bloating components.
- **Strict Type vs. Interface Separation**:
  - Put every `type` alias in its own kebab-case file under `src/types/` and export it from `src/types/index.ts`. Never define `interface` declarations inside `src/types/`.
  - Put every `interface` in its own kebab-case file under `src/interfaces/` (domain interfaces at `src/interfaces/<name>.ts`, component props at `src/interfaces/props/<component>-props.ts`, hook deps/options at `src/interfaces/hooks/<hook>-deps.ts`) and export it from `src/interfaces/index.ts`. Do not leave inline `interface` declarations inside components or hooks.
  - Put runtime constants (arrays, lookup tables, default objects) in `src/constants/`, never in `src/types/` or `src/interfaces/`.

### 5. Performance, Progress, Cancellation & Type Safety
- `tsconfig.json` enforces `strict`, `noUnusedLocals`, and `noUnusedParameters`.
- Avoid triggering full iframe preview re-renders on every keystroke in sidebar metadata inputs: `LeftSidebar.tsx` buffers `title` and `description` locally and commits on `onBlur` (or `Enter`).
- Follow [`.agents/skills/rust-architecture/SKILL.md`](.agents/skills/rust-architecture/SKILL.md) when adding or refactoring Rust modules, PDF themes, or Tauri commands under `src-tauri/`.
- Long-running Rust commands should accept `run_id: Option<String>`, register a per-run `CancelToken` in `PipelineCancelState`, run blocking work via `run_blocking_cancellable` (or `tokio::select!` for async I/O), guard emitted `StageProgressEvent` / `ImageReadyEvent` callbacks with `!token.is_cancelled()`, and clean up any partial output files on `PipelineError::Cancelled`.
- Keep `src-tauri/crates/docpipe-core/src/types/` and the corresponding models in `src/types/` and `src/interfaces/` strictly aligned (`#[serde(rename_all = "camelCase")]`).
- Do not introduce external runtime CLI dependencies (keep everything embedded in Rust).
- Follow [`.agents/skills/ci-workflows/SKILL.md`](.agents/skills/ci-workflows/SKILL.md) whenever adding or refactoring GitHub Actions workflows or composite actions: extract repeated setup steps into `.github/actions/`, compose multi-job stages via `workflow_call`, and pin all external actions in `.github/workflows/` and `.github/actions/` to full 40-character commit SHAs with `# vX.Y.Z` version comments so Dependabot can track and update them cleanly.

### 6. Documentation & Versioning Hygiene
- **Keep `README.md` up to date after each update:** Whenever you add, change, or remove user-facing features, themes, workflows, or commands, update `README.md` in the same change so it always reflects the current app.
- **Keep `AGENTS.md` in sync:** Update the repository layout or conventions here whenever architecture, modules, or IPC commands change meaningfully.
- **Version updates (only when explicitly requested):** Never bump the app version on your own — update the version **only** when the user explicitly asks to. When requested, follow [`.agents/skills/update-version/SKILL.md`](.agents/skills/update-version/SKILL.md).
