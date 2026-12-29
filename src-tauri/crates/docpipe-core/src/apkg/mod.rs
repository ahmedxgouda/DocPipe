mod archive;
mod database;
mod schema;

#[cfg(test)]
mod tests;

use archive::write_apkg_zip;
use database::build_collection_db;

use crate::cancel::CancelToken;
use crate::types::{
    AnkiOptions, ApkgExportSummary, CardSubmission, PipelineError, Result, StageProgressEvent,
};
use std::path::Path;

/// Export selected cards into a genuine, importable Anki `.apkg` archive when AnkiConnect is offline.
pub fn export_apkg_package(
    cards: &[CardSubmission],
    opts: &AnkiOptions,
    output_path: &Path,
) -> Result<ApkgExportSummary> {
    export_apkg_package_with_cancel(cards, opts, output_path, &CancelToken::new(), |_| {})
}

/// Export selected cards into an `.apkg` archive while streaming progress and respecting cancellation.
pub fn export_apkg_package_with_cancel<FProg>(
    cards: &[CardSubmission],
    opts: &AnkiOptions,
    output_path: &Path,
    cancel: &CancelToken,
    mut on_progress: FProg,
) -> Result<ApkgExportSummary>
where
    FProg: FnMut(StageProgressEvent),
{
    cancel.check()?;
    if cards.is_empty() {
        return Err(PipelineError::ApkgExport(
            "Cannot export an empty card queue".to_string(),
        ));
    }

    let parent = output_path.parent().unwrap_or_else(|| Path::new("."));
    std::fs::create_dir_all(parent)?;

    // Keep both intermediates private to this export, on the destination filesystem.
    // Dropping the directory cleans up failed builds without touching a previous deck.
    let staging = tempfile::tempdir_in(parent)?;
    let tmp_db = staging.path().join("collection.anki2");
    let tmp_deck = staging.path().join("deck.apkg");
    let collection = build_collection_db(cards, opts, &tmp_db, cancel, &mut on_progress)?;
    write_apkg_zip(collection, &tmp_deck, cancel, &mut on_progress)?;

    let size_bytes = std::fs::metadata(&tmp_deck)?.len();
    cancel.check()?;
    std::fs::rename(&tmp_deck, output_path)?;
    Ok(ApkgExportSummary {
        output_path: output_path.to_string_lossy().to_string(),
        card_count: cards.len(),
        size_bytes,
        deck_name: opts.deck_name.clone(),
    })
}
