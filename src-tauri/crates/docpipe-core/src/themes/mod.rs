//! Modular PDF theme definitions and registry.
//!
//! # Adding a new theme
//! 1. Add a variant to `crate::types::PdfTheme` (with `kebab-case` serde name).
//! 2. Create `src/themes/<your_theme>.rs` exporting `pub const THEME: ThemeSpec`.
//! 3. Declare the module below and map your `PdfTheme` variant in [`resolve_theme`].
//!
//! No changes are required inside `typst_engine` — typography, colors, margins,
//! RTL defaults, and H2 page-break behavior are all driven by [`ThemeSpec`].

pub mod academic_clean;
pub mod arabic_book;
pub mod arabic_book_dark;
pub mod compact_study_sheet;
pub mod minimal_dark;
pub mod spec;

pub use spec::{callout_colors_for_mode, ThemeColors, ThemeLayout, ThemeSpec, ThemeTypography};

use crate::types::PdfTheme;

/// Resolve a [`PdfTheme`] enum variant to its static [`ThemeSpec`] definition.
pub fn resolve_theme(theme: PdfTheme) -> &'static ThemeSpec {
    match theme {
        PdfTheme::ArabicBook => &arabic_book::THEME,
        PdfTheme::ArabicBookDark => &arabic_book_dark::THEME,
        PdfTheme::MinimalDark => &minimal_dark::THEME,
        PdfTheme::CompactStudySheet => &compact_study_sheet::THEME,
        PdfTheme::AcademicClean => &academic_clean::THEME,
    }
}

/// All registered built-in themes.
pub const ALL_THEMES: &[&ThemeSpec] = &[
    &arabic_book::THEME,
    &arabic_book_dark::THEME,
    &academic_clean::THEME,
    &minimal_dark::THEME,
    &compact_study_sheet::THEME,
];
