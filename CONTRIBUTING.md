# Contributing to DocPipe

Thank you for your interest in contributing to **DocPipe**! Whether you are fixing a bug, adding a PDF theme, improving Arabic/English typography, or enhancing Anki workflows, your contributions are welcome.

---

## Ways to Contribute

- **Report bugs:** Open an issue with your OS, DocPipe version, steps to reproduce, and (when relevant) a minimal Markdown snippet or screenshot.
- **Suggest features:** Describe the workflow problem you want to solve and how it fits into the `Markdown → PDF → Images → Anki` pipeline.
- **Add themes or typography improvements:** DocPipe's PDF themes are data-driven and easy to extend.
- **Improve translations:** Help refine English (`en`) and Arabic (`ar`) copy in `src/lib/i18n.ts`.
- **Submit pull requests:** Fix issues, add tests, or implement enhancements.

---

## Development Setup

### Prerequisites
- **Node.js 22+** and **pnpm 10+**
- **Rust (stable)** via `rustup`
- **Linux (Ubuntu / Debian / Mint) system libraries:**
  ```bash
  sudo apt-get install -y \
    libwebkit2gtk-4.1-dev \
    libgtk-3-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    patchelf
  ```

### Running Locally

```bash
# 1. Install frontend dependencies
pnpm install

# 2. Browser preview mode (fast UI iteration on http://localhost:1420)
pnpm dev

# 3. Full native Tauri v2 desktop app
pnpm tauri dev
```

---

## Architecture & Coding Guidelines

DocPipe is split into two main layers:
- **`src/`** — React 19 + TypeScript + Tailwind CSS v4 + Radix UI frontend.
- **`src-tauri/`** — Tauri v2 IPC shell (`src-tauri/src/commands/`) and the pure-Rust core engine (`src-tauri/crates/docpipe-core/`).

### Rust Core (`src-tauri/`)
- **Zero external CLI dependencies:** All Markdown compilation, Typst PDF generation, font embedding, PDF rasterization (`hayro`), image processing, and `.apkg` creation must stay 100% pure Rust.
- **Modular structure:** Keep Tauri commands grouped by domain under `src-tauri/src/commands/` and core engine features modularized under `src-tauri/crates/docpipe-core/src/`.
- **Cooperative cancellation:** Long-running commands accept `run_id: Option<String>`, check `CancelToken` at stage/loop boundaries, guard emitted progress events with `!token.is_cancelled()`, and clean up partial files when cancelled.
- **Serde alignment:** Keep `#[serde(rename_all = "camelCase")]` structs and `kebab-case` enums aligned with `src/types/` and `src/interfaces/`.

### Frontend (`src/`)
- **Strict TypeScript:** `tsc --noEmit` enforces `strict`, `noUnusedLocals`, and `noUnusedParameters`.
- **Modular components & hooks:** Keep components focused on a single UI responsibility, place stateful domain logic in `src/hooks/`, and keep runtime constants in `src/constants/`.
- **Strict `type` vs. `interface` separation:**
  - Place every `type` alias in its own kebab-case file under `src/types/` and export it from `src/types/index.ts`.
  - Place every `interface` in its own kebab-case file under `src/interfaces/` (`src/interfaces/<name>.ts`, `src/interfaces/props/`, or `src/interfaces/hooks/`) and export it from `src/interfaces/index.ts`.
  - Do not declare inline `interface` definitions inside `.tsx` components or hooks.
- **Bilingual LTR / RTL support:** Use logical Tailwind classes (`border-s`/`border-e`, `ms-*`/`me-*`, `ps-*`/`pe-*`, `text-start`) and add matching keys to both `en` and `ar` in `src/lib/i18n.ts`.

### Keeping PDF & Preview Styling in Sync
Document styling lives in three places — keep all three consistent when modifying themes, covers, typography, or layout:
1. `src-tauri/crates/docpipe-core/src/themes/` & `src-tauri/crates/docpipe-core/src/typst_engine/template.rs` (exported Typst PDF)
2. `src-tauri/crates/docpipe-core/src/markdown/theme_css.rs` (backend HTML preview)
3. `src/lib/markdown-preview.ts` (live iframe preview)

### Adding a New PDF Theme
1. Add a variant to `PdfTheme` in `src-tauri/crates/docpipe-core/src/types/markdown.rs`.
2. Create `src-tauri/crates/docpipe-core/src/themes/<theme_name>.rs` exporting `pub const THEME: ThemeSpec`.
3. Register the module and variant in `src-tauri/crates/docpipe-core/src/themes/mod.rs` (`resolve_theme` and `ALL_THEMES`).
4. Add the matching theme definition in `src/types/pdf-theme.ts`, `src/constants/pipeline.ts`, and `src/lib/markdown-preview.ts`.
5. Update the theme registry test in `src-tauri/crates/docpipe-core/src/typst_engine/tests.rs`.

---

## Verification Before Opening a Pull Request

Run Cargo commands **sequentially** (`src-tauri` and `docpipe-core` share `src-tauri/target`):

```bash
# 1. Rust formatting, clippy lints, and full workspace tests
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --workspace

# 2. Frontend formatting, ESLint, typecheck, Jest tests, and production bundle
pnpm format:check
pnpm lint
pnpm test
pnpm build
```

### Pull Request Checklist
- [ ] All Rust checks/tests (`cargo fmt --check`, `cargo clippy`, `cargo test`) and frontend checks/tests (`pnpm format:check`, `pnpm lint`, `pnpm test`, `pnpm build`) pass with zero errors.
- [ ] New or changed behavior includes unit tests where applicable.
- [ ] UI changes work cleanly in both **English (LTR)** and **Arabic (RTL)** as well as **Dark** and **Light** modes.
- [ ] `README.md` is updated if you added, changed, or removed user-facing features, themes, or workflows.
- [ ] No new external runtime CLI dependencies were introduced.

---

## License

By contributing to DocPipe, you agree that your contributions will be licensed under the **GNU General Public License v3.0** (see [`LICENSE`](LICENSE)).
