# DocPipe

A modern, composable desktop document pipeline built with **Tauri v2 (Rust)**, **React (TypeScript)**, **Tailwind CSS**, **shadcn/ui**, and **Lucide Icons**.

```text
[ Markdown ] ──▶ [ PDF ] ──▶ [ Images ] ──▶ [ Anki ]
```

## Composable Workflows

1. **Full Flow:** `Markdown → PDF → Images → Anki`
2. **PDF to Anki:** `PDF → Images → Anki`
3. **Images to Anki:** `Images → Anki`
4. **MD to PDF:** `Markdown → PDF` (with one-click **Continue to Images →**)

Smart file auto-detection automatically switches to the matching pipeline when you drop a `.md`, `.pdf`, or image file (`.png`, `.jpg`, `.webp`).

## Highlights

- **Bilingual UI:** Full English (LTR) & Arabic (RTL) interface toggle (`عربي` / `EN`) plus Dark & Light mode.
- **100% Pure-Rust Engine (`docpipe-core`) — Zero External CLI Dependencies:**
  - **Markdown → PDF:** Embedded **`typst` + `typst-pdf`** with bundled open-source Arabic (`Amiri`, `Amiri Quran`, `Noto Kufi Arabic`) and Latin/Mono (`DejaVu Sans`, `DejaVu Sans Mono`) fonts — no `weasyprint`, Python, Chromium, or OS fonts required.
  - **PDF Inspection & Rasterization:** Embedded **`hayro`** pure-Rust PDF rasterizer + **`image`** crate (`PNG`/`WebP`, resizing, 90° rotation, whitespace auto-crop) — no `poppler-utils` (`pdftoppm`/`pdfinfo`) required.
  - **Obsidian & Book Publishing:** Primary **Arabic Book (RTL)** and **Arabic Book Dark (RTL)** themes alongside **Academic Clean**, **Minimal Dark**, and **Compact Study Sheet**; full-bleed covers, auto-generated Table of Contents (`فهرس المحتويات`) with real page numbers, `> [!quran]` callouts, 23+ Obsidian callouts, `==highlights==`, `[[wikilinks]]`, `%%comments%%`, and YAML frontmatter stripping.
  - Automatic pasted-image discovery (`<md_dir>` → `./images` → custom folder prompt → Obsidian vault).
  - Automatic exclusion of Cover & Index pages when continuing to Images / Anki.
- **Anki Integration:** Live AnkiConnect v6 (`http://127.0.0.1:8765`) with SHA-1 media deduplication, plus genuine offline `.apkg` export (`rusqlite` bundled + `zip`).

## Development

```bash
# Install frontend dependencies
pnpm install

# Run web preview
pnpm dev

# Run native Tauri v2 desktop app
pnpm tauri dev

# Run Rust pipeline engine tests
cd src-tauri && cargo test -p docpipe-core
```

### System Dependencies (Linux / Ubuntu / Mint — Build Time Only)
- **Zero runtime CLI dependencies** — PDF compilation (`typst`), PDF rasterization (`hayro`), fonts, and SQLite (`.apkg`) are all embedded directly in the Rust binary!
- **Tauri v2 Build Headers (Linux):** `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`
