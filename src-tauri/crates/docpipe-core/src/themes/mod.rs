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
pub mod arabic_andalus;
pub mod arabic_book;
pub mod arabic_book_dark;
pub mod arabic_crimson;
pub mod arabic_midnight;
pub mod arabic_olive_dark;
pub mod arabic_parchment;
pub mod compact_study_sheet;
pub mod editorial_serif;
pub mod forest_sage;
pub mod islamic_cover;
pub mod minimal_dark;
pub mod nord_slate;
pub mod obsidian_amber;
pub mod sepia_reader;
pub mod spec;

pub use spec::{callout_colors_for_mode, ThemeColors, ThemeLayout, ThemeSpec, ThemeTypography};

use crate::types::PdfTheme;

/// Resolve a [`PdfTheme`] enum variant to its static [`ThemeSpec`] definition.
pub fn resolve_theme(theme: PdfTheme) -> &'static ThemeSpec {
    match theme {
        PdfTheme::ArabicBook => &arabic_book::THEME,
        PdfTheme::ArabicBookDark => &arabic_book_dark::THEME,
        PdfTheme::ArabicParchment => &arabic_parchment::THEME,
        PdfTheme::ArabicAndalus => &arabic_andalus::THEME,
        PdfTheme::ArabicCrimson => &arabic_crimson::THEME,
        PdfTheme::ArabicMidnight => &arabic_midnight::THEME,
        PdfTheme::ArabicOliveDark => &arabic_olive_dark::THEME,
        PdfTheme::AcademicClean => &academic_clean::THEME,
        PdfTheme::EditorialSerif => &editorial_serif::THEME,
        PdfTheme::SepiaReader => &sepia_reader::THEME,
        PdfTheme::ForestSage => &forest_sage::THEME,
        PdfTheme::MinimalDark => &minimal_dark::THEME,
        PdfTheme::NordSlate => &nord_slate::THEME,
        PdfTheme::ObsidianAmber => &obsidian_amber::THEME,
        PdfTheme::CompactStudySheet => &compact_study_sheet::THEME,
    }
}

/// All registered built-in themes.
pub const ALL_THEMES: &[&ThemeSpec] = &[
    &arabic_book::THEME,
    &arabic_book_dark::THEME,
    &arabic_parchment::THEME,
    &arabic_andalus::THEME,
    &arabic_crimson::THEME,
    &arabic_midnight::THEME,
    &arabic_olive_dark::THEME,
    &academic_clean::THEME,
    &editorial_serif::THEME,
    &sepia_reader::THEME,
    &forest_sage::THEME,
    &minimal_dark::THEME,
    &nord_slate::THEME,
    &obsidian_amber::THEME,
    &compact_study_sheet::THEME,
];
