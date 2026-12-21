use crate::types::PageMargins;

/// Color palette for a PDF document theme.
#[derive(Debug, Clone, Copy)]
pub struct ThemeColors {
    pub paper_bg: &'static str,
    pub text_col: &'static str,
    pub heading_col: &'static str,
    pub subheading_col: &'static str,
    pub accent: &'static str,
    pub muted: &'static str,
    pub cover_bg: &'static str,
    pub cover_border: &'static str,
    pub cover_title: &'static str,
    pub cover_desc: &'static str,
    pub mark_bg: &'static str,
    pub mark_fg: &'static str,
    pub code_bg: &'static str,
    pub code_border: &'static str,
    pub code_fg: &'static str,
    pub quote_bg: &'static str,
    pub quote_border: &'static str,
    pub table_hdr_bg: &'static str,
    pub table_border: &'static str,
    pub quran_bg: &'static str,
    pub quran_border: &'static str,
    pub quran_hdr: &'static str,
    pub quran_text: &'static str,
    pub bullet_1: &'static str,
    pub bullet_2: &'static str,
    pub bullet_3: &'static str,
    pub bullet_4: &'static str,
    pub list_guide: &'static str,
    pub strong_col: &'static str,
}

/// Typography and vertical rhythm parameters for a PDF theme.
#[derive(Debug, Clone, Copy)]
pub struct ThemeTypography {
    pub body_font: &'static str,
    pub heading_font: &'static str,
    pub body_base_pt: f32,
    pub justify: bool,
    pub leading: &'static str,
    pub par_spacing: &'static str,
    pub list_spacing: &'static str,
    pub list_sub_above: &'static str,
    pub list_sub_below: &'static str,
    pub heading_word_spacing: &'static str,
}

impl ThemeTypography {
    /// Default typography preset for Arabic / RTL book themes.
    pub const ARABIC: Self = Self {
        body_font: "\"Amiri\", \"DejaVu Sans\"",
        heading_font: "\"Noto Kufi Arabic\", \"Amiri\", \"DejaVu Sans\"",
        body_base_pt: 10.5,
        justify: true,
        leading: "0.85em",
        par_spacing: "0.95em",
        list_spacing: "1.25em",
        list_sub_above: "1.1em",
        list_sub_below: "0.85em",
        heading_word_spacing: "62%",
    };

    /// Default typography preset for Latin / LTR document themes.
    pub const LATIN: Self = Self {
        body_font: "\"DejaVu Sans\", \"Amiri\"",
        heading_font: "\"DejaVu Sans\", \"Noto Kufi Arabic\"",
        body_base_pt: 10.2,
        justify: false,
        leading: "0.68em",
        par_spacing: "0.95em",
        list_spacing: "1.05em",
        list_sub_above: "0.85em",
        list_sub_below: "0.6em",
        heading_word_spacing: "100%",
    };
}

/// Layout and behavioral flags for a PDF theme.
#[derive(Debug, Clone, Copy)]
pub struct ThemeLayout {
    pub is_dark: bool,
    pub is_rtl_default: bool,
    pub page_break_on_h2: bool,
    /// Optional fixed page margins `(x, y)` overriding user margin selection (e.g. compact study sheets).
    pub margin_override: Option<(&'static str, &'static str)>,
}

/// Complete, self-contained specification for a DocPipe PDF theme.
///
/// Adding a new theme only requires defining a `ThemeSpec` constant in its own
/// file under `src/themes/` and registering it in `themes::resolve_theme`.
#[derive(Debug, Clone, Copy)]
pub struct ThemeSpec {
    pub id: &'static str,
    pub colors: ThemeColors,
    pub typography: ThemeTypography,
    pub layout: ThemeLayout,
}

impl ThemeSpec {
    /// Whether the document should render right-to-left under this theme and user options.
    pub fn is_rtl(&self, opts_rtl: bool) -> bool {
        opts_rtl || self.layout.is_rtl_default
    }

    /// Resolve effective `(x, y)` page margins for this theme.
    pub fn resolve_margins(&self, margins: PageMargins) -> (&'static str, &'static str) {
        if let Some(fixed) = self.layout.margin_override {
            return fixed;
        }
        match margins {
            PageMargins::Compact => ("12mm", "12mm"),
            PageMargins::Normal => ("16mm", "18mm"),
            PageMargins::Wide => ("22mm", "24mm"),
        }
    }

    /// Resolve `(border_hex, bg_hex)` colors for an Obsidian callout type.
    pub fn callout_colors(&self, ctype: &str) -> (&'static str, &'static str) {
        callout_colors_for_mode(ctype, self.layout.is_dark)
    }
}

pub fn callout_colors_for_mode(ctype: &str, is_dark: bool) -> (&'static str, &'static str) {
    match ctype {
        "info" | "note" => {
            if is_dark {
                ("#38bdf8", "#161920")
            } else {
                ("#1d5c8a", "#eff6ff")
            }
        }
        "tip" | "hint" | "important" | "success" | "check" | "done" => {
            if is_dark {
                ("#10b981", "#13201b")
            } else {
                ("#0e7a5f", "#ecfdf5")
            }
        }
        "warning" | "caution" | "attention" => {
            if is_dark {
                ("#f59e0b", "#1e1910")
            } else {
                ("#b07d2b", "#fffbeb")
            }
        }
        "danger" | "error" | "bug" => {
            if is_dark {
                ("#ef4444", "#211316")
            } else {
                ("#b91c1c", "#fef2f2")
            }
        }
        _ => {
            if is_dark {
                ("#6366f1", "#161920")
            } else {
                ("#4f46e5", "#eef2ff")
            }
        }
    }
}
