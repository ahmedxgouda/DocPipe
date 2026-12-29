# DocPipe

Turn Markdown notes, PDFs, or images into publication-grade books and ready-to-study Anki decks — all inside a fast, self-contained desktop app.

```text
[ Markdown ] ──▶ [ PDF ] ──▶ [ Images ] ──▶ [ Anki ]
```

Built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **Tailwind CSS**, DocPipe embeds its entire document-processing engine (`docpipe-core`) directly into the native binary with **zero external runtime dependencies** — no Python, Chromium, WeasyPrint, Poppler, or system fonts required.

---

## Workflows

Choose a preset or simply drop a `.md`, `.pdf`, or image file (`.png`, `.jpg`, `.webp`) anywhere in the window to switch pipelines automatically:

| Preset | Pipeline | Best For |
| --- | --- | --- |
| **Full Flow** | `Markdown → PDF → Images → Anki` | Compiling notes into a book and turning body pages straight into flashcards |
| **MD to PDF** | `Markdown → PDF` | Exporting styled books with one-click **Continue to Images →** |
| **PDF to Anki** | `PDF → Images → Anki` | Splitting existing PDFs into crisp page cards by custom page ranges |
| **Images to Anki** | `Images → Anki` | Batch-importing, cropping, rotating, and pushing images to Anki |

---

## Key Features

### Pure-Rust Document Engine
- **Embedded Typst PDF Compiler:** Renders Markdown to paginated PDFs via `typst` and `typst-pdf` with bundled open-source classical Islamic book Arabic fonts (`Amiri` Regular/Bold/Italic/BoldItalic, `Amiri Quran`, `Noto Kufi Arabic`) and Latin/Monospace (`DejaVu Sans`, `DejaVu Sans Mono`) fonts.
- **Built-in PDF Rasterizer & Image Tools:** Inspects and renders PDF pages natively with `hayro` and `image`, supporting custom DPI, PNG/WebP output, max-width resizing, 90° rotation, and automatic whitespace margin cropping.

### Obsidian & Book Publishing
- **Fifteen Built-in Themes:** Seven Arabic RTL themes with classical **Amiri** Islamic book typography (**Arabic Book**, **Arabic Book Dark**, **Arabic Parchment**, **Arabic Andalus**, **Arabic Crimson**, **Arabic Midnight**, and **Arabic Olive Dark**) alongside eight English / Latin LTR themes (**Academic Clean**, **Editorial Serif**, **Sepia Reader**, **Forest Sage**, **Minimal Dark**, **Nord Slate**, **Obsidian Amber**, and **Compact Study Sheet**), complete with quick All / English / Arabic theme filtering.
- **Illuminated Islamic & Custom Covers:** Built-in vector Islamic ornamental cover (Rub el Hizb geometric lattice, gilded triple border, arabesque corner medallions, Taj arch finials, and `Amiri Quran` Basmala), or choose your own custom cover image (`PNG`, `JPG`, `WebP`, `SVG`) with **Fill Page** / **Fit Whole** sizing and an optional framed title & subtitle overlay.
- **Book Structure & Syntax:** Auto-generated Table of Contents (`فهرس المحتويات`) with exact page numbers, `> [!quran]` callouts, 23+ Obsidian callouts, `==highlights==`, `[[wikilinks]]`, `%%comments%%`, and YAML frontmatter stripping.
- **Smart Asset & Page Handling:** Automatically locates pasted images (`<md_dir>` → `./images` → custom folder → Obsidian vault) and excludes Cover & Index pages when moving from PDF to Anki.

### Anki Integration & Workflow Control
- **Live Sync or Offline Export:** Push directly to Anki via AnkiConnect v6 (`http://127.0.0.1:8765`) with SHA-1 media deduplication, or export standalone `.apkg` deck packages offline (`rusqlite` + `zip`).
- **Instant Cancellation:** Stop any running stage — PDF compilation, page rasterization, image imports/batch transforms, AnkiConnect uploads, or `.apkg` packaging — at any time using the **Cancel** button or `Esc`, with automatic cleanup of partial files. When exporting over an existing `.apkg`, the previous deck stays in place until the new archive is complete.
- **Bilingual, Resizable & Theme-Aware UI:** Switch live between **English (LTR)** and **Arabic (عربي / RTL)** as well as **Dark** and **Light** modes, and drag the panel dividers to resize the Settings sidebar, Markdown editor, Live PDF preview, and Anki Card Queue (double-click any divider to reset; sizes persist automatically).
- **Built-in Release Updater:** Checks GitHub Releases / tags for newer versions on startup or on demand from the header bar, and downloads, verifies, installs, and relaunches updates natively via **Tauri Updater** (`tauri-plugin-updater` + `tauri-plugin-process`).

---

## Local Development

### Prerequisites
- **Node.js 22+** and **pnpm 10+**
- **Rust (stable)** via `rustup`
- **Linux build headers (Ubuntu / Debian / Mint only):**
  ```bash
  sudo apt-get install -y \
    libwebkit2gtk-4.1-dev \
    libgtk-3-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    patchelf
  ```

### Commands

```bash
# Install frontend dependencies
pnpm install

# Start the browser preview dev server (http://localhost:1420)
pnpm dev

# Launch the native Tauri v2 desktop app
pnpm tauri dev

# Build production installers locally
pnpm tauri build

# Run frontend formatting, lint, typecheck, and Jest unit tests
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test

# Run Rust formatting, lint, and test checks
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --workspace
```

---

## Releases

Publishing a Release on GitHub triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds and attaches native Tauri v2 installers directly to the release:

- **macOS:** Apple Silicon (`aarch64-apple-darwin`) and Intel (`x86_64-apple-darwin`) — `.dmg` / `.app`
- **Windows:** x64 (`x86_64-pc-windows-msvc`) — `.msi` / NSIS `.exe`
- **Linux:** x64 (`ubuntu-22.04`) — `.deb`, `.rpm`, `.AppImage`

### Enabling Signed In-App Updates
To enable signed one-click in-app updates via `latest.json` on GitHub Releases:
1. Generate a signing keypair locally (never commit the private key):
   ```bash
   pnpm tauri signer generate -w ~/.tauri/docpipe.key
   ```
2. Paste the generated public key into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
3. Add the private key contents as the `TAURI_SIGNING_PRIVATE_KEY` (and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) repository secret in GitHub Actions. The release workflow will then sign updater bundles and publish `latest.json` automatically on every GitHub Release.

---

## Contributing

Contributions are welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, architecture conventions, theme guidelines, and the pull request checklist.
