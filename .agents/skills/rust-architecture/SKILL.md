---
name: rust-architecture
description: >-
  Use this skill when creating, refactoring, or splitting Rust modules, PDF
  themes, Typst templates, document processors, serde models, or Tauri IPC
  commands in DocPipe (`src-tauri/`). Enforces DocPipe's modular pure-Rust
  architecture: domain-split directory modules, data-driven `ThemeSpec` themes,
  cooperative `CancelToken` cancellation, camelCase serde alignment, and zero
  external CLI dependencies.
---

# DocPipe Rust Architecture Skill

Follow these structural rules whenever adding features or refactoring Rust code
under `src-tauri/`.

## Directory Responsibilities

```text
src-tauri/
├── src/
│   ├── main.rs                    # Binary entry point
│   ├── lib.rs                     # Tauri builder, state & explicit command registration
│   └── commands/                  # Async Tauri IPC commands split by pipeline domain
│       ├── mod.rs                 # Declares domain modules & re-exports PipelineCancelState
│       ├── cancel_state.rs        # PipelineCancelState, run_blocking_cancellable, event constants
│       ├── markdown.rs            # Preview, missing images, layout measurement, PDF export + ticker
│       ├── pdf.rs                 # PDF inspection & streaming rasterization
│       ├── images.rs              # Image import & rotate/crop transforms
│       ├── anki.rs                # AnkiConnect queries/push & .apkg export
│       └── preferences.rs         # Load/save persisted user preferences
└── crates/docpipe-core/src/
    ├── lib.rs                     # Public module tree & crate-level re-exports
    ├── cancel.rs                  # Cooperative CancelToken (sync + async watch)
    ├── page_range.rs              # Page range parser & natural filename sort key
    ├── preferences.rs             # Config directory persistence
    ├── types/                     # Serde models split by domain (re-exported via mod.rs)
    │   ├── mod.rs
    │   ├── error.rs               # PipelineError & Result<T>
    │   ├── pipeline.rs            # Stages, presets, progress/image events, preferences
    │   ├── markdown.rs            # PdfTheme, PageSize, PageMargins, MarkdownOptions/Results
    │   ├── image.rs               # ImageFormat, ImageOptions, PageImage, ImageTransformOp
    │   └── anki.rs                # AnkiOptions, FieldMapping, CardSubmission, summaries
    ├── themes/                    # Data-driven PDF theme system (one file per theme)
    │   ├── mod.rs                 # resolve_theme(PdfTheme) & ALL_THEMES registry
    │   ├── spec.rs                # ThemeSpec, ThemeColors, ThemeTypography, ThemeLayout
    │   └── <theme_name>.rs        # pub const THEME: ThemeSpec = ...
    ├── typst_engine/              # Embedded Typst 0.15.1 + typst-pdf compiler
    │   ├── mod.rs                 # Public render_markdown_to_pdf_typst* API & re-exports
    │   ├── world.rs               # Bundled fonts (assets/fonts/), DocPipeWorld, compile
    │   ├── template.rs            # Theme-driven preamble, cover, TOC & build_typst_document
    │   ├── markdown_converter.rs  # Obsidian callouts/wikilinks/images/tables -> Typst body
    │   ├── markup.rs              # Scale/pt helpers, escaping, inline formatting, image emit
    │   ├── layout.rs              # Front-matter detection & measure_markdown_layout
    │   └── tests.rs               # Unit tests
    ├── markdown/                  # Obsidian preprocessing & backend HTML preview
    │   ├── mod.rs                 # Public PDF render wrapper & crate-internal exports
    │   ├── obsidian.rs            # Frontmatter, comments, callouts, wikilinks, fences
    │   ├── image_resolver.rs      # VaultImageResolver lookup order
    │   ├── toc.rs                 # Heading IDs & TOC HTML generation
    │   ├── theme_css.rs           # ThemeSpec-driven CSS (scoped under .content)
    │   ├── html_compiler.rs       # CompiledDocument, HTML preview & missing image check
    │   └── tests.rs               # Unit tests
    ├── pdf/                       # Pure-Rust hayro PDF inspection & streaming rasterization
    │   ├── mod.rs
    │   ├── inspect.rs
    │   ├── rasterize.rs
    │   └── tests.rs
    ├── image_ops/                 # Image encoding/thumbnails & in-place transforms
    │   ├── mod.rs
    │   ├── encode.rs
    │   └── transform.rs
    ├── anki_connect/              # AnkiConnect v6 HTTP client & card push
    │   ├── mod.rs
    │   ├── client.rs
    │   ├── push.rs
    │   └── note_builder.rs        # SHA-1 media filenames & HTML note field builder
    └── apkg/                      # Offline .apkg exporter
        ├── mod.rs
        ├── schema.rs              # SQLite DDL & Anki JSON metadata builders
        ├── database.rs            # collection.anki2 SQLite builder
        ├── archive.rs             # Cancellable ZIP writer with partial-file cleanup
        └── tests.rs
```

## Design Rules

### 1. Pure Rust, Zero External CLI Dependencies
- Keep all document compilation, font loading, PDF inspection/rasterization,
  image manipulation, and `.apkg` creation 100% embedded in Rust inside
  `docpipe-core`. Never shell out to external CLIs (`weasyprint`, `chromium`,
  `pdftoppm`, `pdfinfo`, etc.).
- Keep embedded fonts in `src-tauri/crates/docpipe-core/assets/fonts/` and load
  them through `typst_engine/world.rs`.

### 2. Single-Responsibility Directory Modules
- When a module grows beyond a single concern (e.g., schema + DB + archive, or
  world + template + converter + layout), convert it into a directory module
  `<domain>/mod.rs` with focused submodules.
- Keep `mod.rs` thin: declare submodules, re-export the public facade cleanly so
  callers stay decoupled from internal file layout, and place multi-test suites
  in `<domain>/tests.rs`.
- Put shared serde models in `docpipe-core/src/types/<domain>.rs` and re-export
  them from `types/mod.rs` (and crate root `lib.rs`).

### 3. Data-Driven PDF Themes (`src/themes/`)
Never add `match opts.theme` branches inside `typst_engine/` or
`markdown/theme_css.rs`. All visual and behavioral differences belong on
`ThemeSpec` (`ThemeColors`, `ThemeTypography`, `ThemeLayout`).

To add a new PDF theme:
1. Add the enum variant to `PdfTheme` in
   `src-tauri/crates/docpipe-core/src/types/markdown.rs` (kebab-case serde).
2. Create `src-tauri/crates/docpipe-core/src/themes/<theme_name>.rs` exporting
   `pub const THEME: ThemeSpec` (reuse `ThemeTypography::ARABIC` or
   `ThemeTypography::LATIN` with struct update syntax when appropriate).
3. Declare the module and register the variant in
   `src-tauri/crates/docpipe-core/src/themes/mod.rs` (`resolve_theme` and
   `ALL_THEMES`).
4. Add a matching entry in the frontend (`src/types/pdf-theme.ts`,
   `src/constants/pipeline.ts`, and `src/lib/markdown-preview.ts`) so PDF
   output, backend HTML preview, and live iframe preview stay in sync.

### 4. Accurate Front-Matter & TOC Measurement
- Measure `front_matter_pages` and TOC heading pages (`h2..h6`) from the
  already-compiled full Typst `PagedDocument` via `doc.introspector()`
  (`<docpipe-body-start>` label and `HeadingElem`). Never recompile with an
  empty body to count front-matter pages.
- Persist `docpipe-front-matter:<N>` into `doc.info_mut().keywords` on exported
  PDFs so `pdf::inspect_pdf` recovers the exact excluded page count when the
  PDF is re-opened.
- Scope HTML body list styles under `.content ...` in
  `markdown/theme_css.rs` so `.toc-list` is never styled as a body bullet list.

### 5. Cooperative Cancellation & Tauri IPC Commands
- Group Tauri commands by pipeline domain under `src-tauri/src/commands/` and
  register each command explicitly in `src-tauri/src/lib.rs` via
  `commands::<domain>::<command>`.
- Long-running commands must:
  1. Accept `run_id: Option<String>` and register a `CancelGuard` in
     `PipelineCancelState`.
  2. Run blocking work via `run_blocking_cancellable` (or `tokio::select!` with
     `cancel.wait_cancelled()` for async I/O).
  3. Check `cancel.check()?` at stage and loop boundaries inside `docpipe-core`.
  4. Guard emitted `EVENT_STAGE_PROGRESS` / `EVENT_IMAGE_READY` callbacks with
     `!token.is_cancelled()`.
  5. Remove any partial output or temporary files on `PipelineError::Cancelled`.

### 6. Serde / Frontend Alignment
- Keep `#[serde(rename_all = "camelCase")]` structs and `kebab-case` enums in
  `docpipe-core/src/types/` strictly synchronized with `src/types/` and
  `src/interfaces/`.

## Verification Checklist

Run Cargo commands **sequentially** (`src-tauri` and `docpipe-core` share
`src-tauri/target`):

1. **Check no hardcoded `PdfTheme::` branches leaked into rendering modules:**
   ```bash
   grep -rn "PdfTheme::" src-tauri/crates/docpipe-core/src/typst_engine/ src-tauri/crates/docpipe-core/src/markdown/theme_css.rs
   ```
   Expected: matches only in `typst_engine/tests.rs` (none in non-test code).

2. **Run core unit tests (covers themes, Typst layout, Markdown, PDF, APKG, cancellation):**
   ```bash
   cargo test --manifest-path src-tauri/crates/docpipe-core/Cargo.toml
   ```

3. **Run full Tauri compile check:**
   ```bash
   cargo check --manifest-path src-tauri/Cargo.toml
   ```
   *(If another process such as an IDE or `tauri dev` holds a lock on
   `src-tauri/target/debug/.cargo-lock`, pass `--offline --target-dir /tmp/docpipe-target`
   and clean up `/tmp/docpipe-target` afterward.)*
