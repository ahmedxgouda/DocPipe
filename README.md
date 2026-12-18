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
- **Obsidian & Book Publishing Engine (`docpipe-core`):**
  - Primary **Arabic Book (RTL)** and **Arabic Book Dark (RTL)** themes alongside **Academic Clean**, **Minimal Dark**, and **Compact Study Sheet**.
  - Decorative full-bleed cover pages, auto-generated Table of Contents (`فهرس المحتويات`) with dotted leaders & page numbers, `> [!quran]` callouts, 23+ Obsidian callout types, `==highlights==`, `[[wikilinks]]`, `%%comments%%`, and YAML frontmatter stripping.
  - Automatic pasted-image discovery (`<md_dir>` → `./images` → custom folder prompt → Obsidian vault).
  - Automatic exclusion of Cover & Index pages when continuing to Images / Anki.
- **PDF & Image Processing:** Streaming `pdftoppm` rasterization (`150–300 DPI`), `PNG`/`WebP` conversion, resizing, 90° rotation, and whitespace auto-crop.
- **Anki Integration:** Live AnkiConnect v6 (`http://127.0.0.1:8765`) with SHA-1 media deduplication, plus genuine offline `.apkg` export.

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

### System Dependencies (Linux / Ubuntu / Mint)
- **PDF / Rendering:** `weasyprint`, `poppler-utils` (`pdfinfo`, `pdftoppm`), Arabic fonts (`fonts-hosny-amiri`, `fonts-noto-core`)
- **Tauri v2 Build Headers:** `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`
