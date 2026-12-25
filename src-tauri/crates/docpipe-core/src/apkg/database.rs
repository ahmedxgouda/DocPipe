use super::schema::{
    build_conf_json, build_dconf_json, build_decks_json, build_models_json, collect_field_names,
    ANKI2_SCHEMA,
};
use crate::anki_connect::{build_note_fields, content_addressed_filename};
use crate::cancel::CancelToken;
use crate::types::{
    AnkiOptions, CardSubmission, PipelineError, PipelineStage, Result, StageProgressEvent,
};
use chrono::Utc;
use rusqlite::{params, Connection};
use sha1::{Digest, Sha1};
use std::collections::HashMap;
use std::path::Path;

pub(super) struct CollectionBuildResult {
    pub(super) db_bytes: Vec<u8>,
    pub(super) media_manifest: HashMap<String, String>,
    pub(super) media_blobs: Vec<(String, Vec<u8>)>,
}

/// Build an Anki `collection.anki2` SQLite database in a temporary file, returning its bytes and collected media.
pub(super) fn build_collection_db<FProg>(
    cards: &[CardSubmission],
    opts: &AnkiOptions,
    tmp_db_path: &Path,
    cancel: &CancelToken,
    on_progress: &mut FProg,
) -> Result<CollectionBuildResult>
where
    FProg: FnMut(StageProgressEvent),
{
    let now_secs = Utc::now().timestamp();
    let now_ms = Utc::now().timestamp_millis();
    let deck_id: i64 = (now_ms % 1_000_000_000_000) + 1_600_000_000_000;
    let model_id: i64 = deck_id + 1;
    let field_names = collect_field_names(opts);

    if tmp_db_path.exists() {
        let _ = std::fs::remove_file(tmp_db_path);
    }

    let mut media_manifest: HashMap<String, String> = HashMap::new();
    let mut media_blobs: Vec<(String, Vec<u8>)> = Vec::with_capacity(cards.len());

    {
        let conn = Connection::open(tmp_db_path)
            .map_err(|e| PipelineError::ApkgExport(format!("SQLite open failed: {e}")))?;

        conn.execute_batch(ANKI2_SCHEMA)
            .map_err(|e| PipelineError::ApkgExport(format!("SQLite schema error: {e}")))?;

        let models_json = build_models_json(opts, &field_names, deck_id, model_id, now_secs);
        let decks_json = build_decks_json(&opts.deck_name, deck_id, now_secs);
        let conf_json = build_conf_json(deck_id, model_id);
        let dconf_json = build_dconf_json();

        conn.execute(
            "INSERT INTO col VALUES (1, ?1, ?2, ?3, 11, 0, 0, 0, ?4, ?5, ?6, ?7, '{}')",
            params![
                now_secs,
                now_ms,
                now_ms,
                conf_json.to_string(),
                models_json.to_string(),
                decks_json.to_string(),
                dconf_json.to_string()
            ],
        )
        .map_err(|e| PipelineError::ApkgExport(format!("Insert col failed: {e}")))?;

        let tags_str = if opts.tags.is_empty() {
            String::new()
        } else {
            format!(" {} ", opts.tags.join(" "))
        };

        let total = cards.len();
        for (i, card) in cards.iter().enumerate() {
            if cancel.is_cancelled() {
                drop(conn);
                let _ = std::fs::remove_file(tmp_db_path);
                return Err(PipelineError::Cancelled);
            }
            on_progress(StageProgressEvent {
                stage: PipelineStage::Anki,
                status: "running".to_string(),
                current: i,
                total,
                percent: 10.0 + (i as f32 / total as f32) * 50.0,
                message: format!("Preparing card {}/{total} ({})...", i + 1, card.image_name),
            });

            let img_bytes = std::fs::read(&card.image_path)?;
            let media_name = content_addressed_filename(&card.image_name, &img_bytes);
            let media_key = i.to_string();
            media_manifest.insert(media_key.clone(), media_name.clone());
            media_blobs.push((media_key, img_bytes));

            let field_map = build_note_fields(card, opts, &media_name);
            let ordered_values: Vec<String> = field_names
                .iter()
                .map(|f| field_map.get(f).cloned().unwrap_or_default())
                .collect();
            let flds_joined = ordered_values.join("\x1f");
            let sfld = ordered_values.first().cloned().unwrap_or_default();
            let csum = field_checksum(&sfld);

            let note_id = now_ms + (i as i64) * 10 + 1;
            let card_id = note_id + 1;
            let guid = format!("as-{:x}-{}", note_id, i);

            conn.execute(
                "INSERT INTO notes VALUES (?1, ?2, ?3, ?4, -1, ?5, ?6, ?7, ?8, 0, '')",
                params![
                    note_id,
                    guid,
                    model_id,
                    now_secs,
                    tags_str,
                    flds_joined,
                    sfld,
                    csum
                ],
            )
            .map_err(|e| PipelineError::ApkgExport(format!("Insert note failed: {e}")))?;

            conn.execute(
                "INSERT INTO cards VALUES (?1, ?2, ?3, 0, ?4, -1, 0, 0, ?5, 0, 0, 0, 0, 0, 0, 0, 0, '')",
                params![card_id, note_id, deck_id, now_secs, (i + 1) as i64],
            )
            .map_err(|e| PipelineError::ApkgExport(format!("Insert card failed: {e}")))?;
        }
    }

    if cancel.is_cancelled() {
        let _ = std::fs::remove_file(tmp_db_path);
        return Err(PipelineError::Cancelled);
    }

    let db_bytes = std::fs::read(tmp_db_path)?;
    let _ = std::fs::remove_file(tmp_db_path);

    Ok(CollectionBuildResult {
        db_bytes,
        media_manifest,
        media_blobs,
    })
}

fn field_checksum(first_field: &str) -> i64 {
    let mut hasher = Sha1::new();
    hasher.update(first_field.as_bytes());
    let digest = hasher.finalize();
    u32::from_be_bytes([digest[0], digest[1], digest[2], digest[3]]) as i64
}
