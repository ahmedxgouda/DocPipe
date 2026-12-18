use crate::types::{PipelineError, Result};
use std::collections::BTreeSet;

/// Parse a human-friendly page range expression such as `"1-5, 8, 10-12"`.
/// Blank input returns all pages `1..=max_pages`.
pub fn parse_page_range(expr: &str, max_pages: u32) -> Result<Vec<u32>> {
    if max_pages == 0 {
        return Ok(Vec::new());
    }
    let trimmed = expr.trim();
    if trimmed.is_empty() {
        return Ok((1..=max_pages).collect());
    }

    let mut pages = BTreeSet::new();
    for raw_part in trimmed.split(',') {
        let part = raw_part.trim();
        if part.is_empty() {
            continue;
        }
        if let Some((left, right)) = part.split_once('-') {
            let start: u32 = left
                .trim()
                .parse()
                .map_err(|_| PipelineError::InvalidPageRange(format!("Invalid page number in '{part}'")))?;
            let end_str = right.trim();
            let end: u32 = if end_str.is_empty() {
                max_pages
            } else {
                end_str.parse().map_err(|_| {
                    PipelineError::InvalidPageRange(format!("Invalid end page in '{part}'"))
                })?
            };

            if start == 0 || end == 0 {
                return Err(PipelineError::InvalidPageRange(
                    "Page numbers start at 1".to_string(),
                ));
            }
            if start > end {
                return Err(PipelineError::InvalidPageRange(format!(
                    "Start page {start} exceeds end page {end} in '{part}'"
                )));
            }
            let clamped_end = end.min(max_pages);
            if start <= max_pages {
                for p in start..=clamped_end {
                    pages.insert(p);
                }
            }
        } else {
            let page: u32 = part
                .parse()
                .map_err(|_| PipelineError::InvalidPageRange(format!("Invalid page '{part}'")))?;
            if page == 0 {
                return Err(PipelineError::InvalidPageRange(
                    "Page numbers start at 1".to_string(),
                ));
            }
            if page <= max_pages {
                pages.insert(page);
            }
        }
    }

    if pages.is_empty() {
        return Err(PipelineError::InvalidPageRange(format!(
            "No pages from '{trimmed}' fall within 1..={max_pages}"
        )));
    }

    Ok(pages.into_iter().collect())
}

/// Natural numeric filename comparator matching `anki-automation.py`'s `sortByNumber`.
pub fn extract_sort_key(name: &str) -> (u64, String) {
    let digits: String = name
        .chars()
        .skip_while(|c| !c.is_ascii_digit())
        .take_while(|c| c.is_ascii_digit())
        .collect();
    let num = digits.parse::<u64>().unwrap_or(u64::MAX);
    (num, name.to_lowercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_blank_as_all_pages() {
        assert_eq!(parse_page_range("", 4).unwrap(), vec![1, 2, 3, 4]);
    }

    #[test]
    fn parses_mixed_ranges_and_deduplicates() {
        assert_eq!(
            parse_page_range("1-3, 8, 2-4, 10", 12).unwrap(),
            vec![1, 2, 3, 4, 8, 10]
        );
    }

    #[test]
    fn clamps_upper_bound() {
        assert_eq!(parse_page_range("3-99", 5).unwrap(), vec![3, 4, 5]);
    }

    #[test]
    fn rejects_reversed_range() {
        assert!(parse_page_range("5-2", 10).is_err());
    }

    #[test]
    fn natural_sort_handles_page_numbers() {
        let mut names = vec!["page_10.png", "page_2.png", "page_1.png"];
        names.sort_by_key(|n| extract_sort_key(n));
        assert_eq!(names, vec!["page_1.png", "page_2.png", "page_10.png"]);
    }
}
