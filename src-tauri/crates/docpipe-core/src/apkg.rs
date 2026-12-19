use crate::anki_connect::{build_note_fields, content_addressed_filename};
use crate::cancel::CancelToken;
use crate::types::{
    AnkiOptions, ApkgExportSummary, CardSubmission, PipelineError, PipelineStage, Result,
    StageProgressEvent,
};
use chrono::Utc;
use rusqlite::{params, Connection};
use serde_json::json;
use sha1::{Digest, Sha1};
use std::collections::HashMap;
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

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

    if let Some(parent) = output_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let now_secs = Utc::now().timestamp();
    let now_ms = Utc::now().timestamp_millis();
    let deck_id: i64 = (now_ms % 1_000_000_000_000) + 1_600_000_000_000;
    let model_id: i64 = deck_id + 1;

    // Collect ordered unique fields for the note model
    let mut field_names = vec![opts.field_mapping.image_field.clone()];
    if !field_names.contains(&opts.field_mapping.prompt_field) {
        field_names.push(opts.field_mapping.prompt_field.clone());
    }
    if let Some(ref extra) = opts.field_mapping.extra_field {
        if !extra.is_empty() && !field_names.contains(extra) {
            field_names.push(extra.clone());
        }
    }
    if field_names.len() < 2 {
        field_names.push("Back".to_string());
    }

    let tmp_db = output_path.with_extension("collection.anki2.tmp");
    if tmp_db.exists() {
        let _ = std::fs::remove_file(&tmp_db);
    }

    let mut media_manifest: HashMap<String, String> = HashMap::new();
    let mut media_blobs: Vec<(String, Vec<u8>)> = Vec::with_capacity(cards.len());

    {
        let conn = Connection::open(&tmp_db)
            .map_err(|e| PipelineError::ApkgExport(format!("SQLite open failed: {e}")))?;

        conn.execute_batch(
            r#"
            CREATE TABLE col (
                id integer primary key,
                crt integer not null,
                mod integer not null,
                scm integer not null,
                ver integer not null,
                dty integer not null,
                usn integer not null,
                ls integer not null,
                conf text not null,
                models text not null,
                decks text not null,
                dconf text not null,
                tags text not null
            );
            CREATE TABLE notes (
                id integer primary key,
                guid text not null,
                mid integer not null,
                mod integer not null,
                usn integer not null,
                tags text not null,
                flds text not null,
                sfld integer not null,
                csum integer not null,
                flags integer not null,
                data text not null
            );
            CREATE TABLE cards (
                id integer primary key,
                nid integer not null,
                did integer not null,
                ord integer not null,
                mod integer not null,
                usn integer not null,
                type integer not null,
                queue integer not null,
                due integer not null,
                ivl integer not null,
                factor integer not null,
                reps integer not null,
                lapses integer not null,
                left integer not null,
                odue integer not null,
                odid integer not null,
                flags integer not null,
                data text not null
            );
            CREATE TABLE revlog (
                id integer primary key,
                cid integer not null,
                usn integer not null,
                ease integer not null,
                ivl integer not null,
                lastIvl integer not null,
                factor integer not null,
                time integer not null,
                type integer not null
            );
            CREATE TABLE graves (
                usn integer not null,
                oid integer not null,
                type integer not null
            );
            CREATE INDEX ix_notes_usn on notes (usn);
            CREATE INDEX ix_cards_usn on cards (usn);
            CREATE INDEX ix_revlog_usn on revlog (usn);
            CREATE INDEX ix_cards_nid on cards (nid);
            CREATE INDEX ix_cards_sched on cards (did, queue, due);
            CREATE INDEX ix_revlog_cid on revlog (cid);
            CREATE INDEX ix_notes_csum on notes (csum);
            "#,
        )
        .map_err(|e| PipelineError::ApkgExport(format!("SQLite schema error: {e}")))?;

        let flds_json: Vec<serde_json::Value> = field_names
            .iter()
            .enumerate()
            .map(|(ord, name)| {
                json!({
                    "name": name,
                    "ord": ord,
                    "sticky": false,
                    "rtl": false,
                    "font": "Inter",
                    "size": 20,
                    "media": []
                })
            })
            .collect();

        let qfmt = format!("{{{{{}}}}}", field_names[0]);
        let afmt = format!(
            "{{{{FrontSide}}}}<hr id=answer>{{{{{}}}}}",
            field_names[1]
        );

        let models_json = json!({
            model_id.to_string(): {
                "id": model_id,
                "name": opts.model_name,
                "type": 0,
                "mod": now_secs,
                "usn": -1,
                "sortf": 0,
                "did": deck_id,
                "tmpls": [{
                    "name": "Card 1",
                    "ord": 0,
                    "qfmt": qfmt,
                    "afmt": afmt,
                    "bqfmt": "",
                    "bafmt": "",
                    "did": null
                }],
                "flds": flds_json,
                "css": ".card { font-family: Inter, sans-serif; font-size: 18px; text-align: center; color: #1f2937; background-color: #ffffff; } img { max-width: 100%; height: auto; border-radius: 6px; }",
                "latexPre": "",
                "latexPost": "",
                "latexsvg": false,
                "req": [[0, "all", [0]]]
            }
        });

        let decks_json = json!({
            "1": {
                "id": 1,
                "mod": now_secs,
                "name": "Default",
                "usn": 0,
                "lrnToday": [0, 0],
                "revToday": [0, 0],
                "newToday": [0, 0],
                "timeToday": [0, 0],
                "collapsed": false,
                "desc": "",
                "dyn": 0,
                "conf": 1,
                "extendNew": 10,
                "extendRev": 50
            },
            deck_id.to_string(): {
                "id": deck_id,
                "mod": now_secs,
                "name": opts.deck_name,
                "usn": -1,
                "lrnToday": [0, 0],
                "revToday": [0, 0],
                "newToday": [0, 0],
                "timeToday": [0, 0],
                "collapsed": false,
                "desc": "Generated by DocPipe",
                "dyn": 0,
                "conf": 1,
                "extendNew": 10,
                "extendRev": 50
            }
        });

        let conf_json = json!({
            "nextPos": 1,
            "estTimes": true,
            "activeDecks": [deck_id],
            "sortType": "noteFld",
            "timeLim": 0,
            "sortBackwards": false,
            "addToCur": true,
            "curDeck": deck_id,
            "newBury": true,
            "newSpread": 0,
            "dueCounts": true,
            "curModel": model_id.to_string(),
            "collapseTime": 1200
        });

        let dconf_json = json!({
            "1": {
                "id": 1,
                "mod": 0,
                "name": "Default",
                "usn": 0,
                "maxTaken": 60,
                "autoplay": true,
                "timer": 0,
                "replayq": true,
                "new": {
                    "bury": true,
                    "delays": [1, 10],
                    "initialFactor": 2500,
                    "ints": [1, 4, 7],
                    "order": 1,
                    "perDay": 20
                },
                "rev": {
                    "bury": true,
                    "ease4": 1.3,
                    "fuzz": 0.05,
                    "ivlFct": 1,
                    "maxIvl": 36500,
                    "minSpace": 1,
                    "perDay": 200
                },
                "lapse": {
                    "delays": [10],
                    "leechAction": 0,
                    "leechFails": 8,
                    "minInt": 1,
                    "mult": 0
                }
            }
        });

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
                let _ = std::fs::remove_file(&tmp_db);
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
                params![note_id, guid, model_id, now_secs, tags_str, flds_joined, sfld, csum],
            )
            .map_err(|e| PipelineError::ApkgExport(format!("Insert note failed: {e}")))?;

            conn.execute(
                "INSERT INTO cards VALUES (?1, ?2, ?3, 0, ?4, -1, 0, 0, ?5, 0, 0, 0, 0, 0, 0, 0, 0, '')",
                params![card_id, note_id, deck_id, now_secs, (i + 1) as i64],
            )
            .map_err(|e| PipelineError::ApkgExport(format!("Insert card failed: {e}")))?;
        }
    }

    // Assemble ZIP archive
    if cancel.is_cancelled() {
        let _ = std::fs::remove_file(&tmp_db);
        return Err(PipelineError::Cancelled);
    }
    let db_bytes = std::fs::read(&tmp_db)?;
    let _ = std::fs::remove_file(&tmp_db);

    if cancel.is_cancelled() {
        return Err(PipelineError::Cancelled);
    }

    let total_blobs = media_blobs.len();
    let zip_result: Result<()> = (|| {
        let file = std::fs::File::create(output_path)?;
        let mut zip = ZipWriter::new(file);
        let zip_opts =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

        zip.start_file("collection.anki2", zip_opts)
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        zip.write_all(&db_bytes)?;

        let media_json = serde_json::to_string(&media_manifest)?;
        zip.start_file("media", zip_opts)
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        zip.write_all(media_json.as_bytes())?;

        for (idx, (key, data)) in media_blobs.into_iter().enumerate() {
            cancel.check()?;
            on_progress(StageProgressEvent {
                stage: PipelineStage::Anki,
                status: "running".to_string(),
                current: idx,
                total: total_blobs,
                percent: 65.0 + (idx as f32 / total_blobs.max(1) as f32) * 30.0,
                message: format!("Packaging media {}/{total_blobs} into .apkg...", idx + 1),
            });
            zip.start_file(&key, zip_opts)
                .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
            zip.write_all(&data)?;
        }

        cancel.check()?;
        zip.finish()
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        Ok(())
    })();

    if let Err(err) = zip_result {
        let _ = std::fs::remove_file(output_path);
        return Err(err);
    }

    let size_bytes = std::fs::metadata(output_path)?.len();
    Ok(ApkgExportSummary {
        output_path: output_path.to_string_lossy().to_string(),
        card_count: cards.len(),
        size_bytes,
        deck_name: opts.deck_name.clone(),
    })
}

fn field_checksum(first_field: &str) -> i64 {
    let mut hasher = Sha1::new();
    hasher.update(first_field.as_bytes());
    let digest = hasher.finalize();
    u32::from_be_bytes([digest[0], digest[1], digest[2], digest[3]]) as i64
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};
    use tempfile::tempdir;

    #[test]
    fn creates_valid_apkg_archive() {
        let dir = tempdir().unwrap();
        let img_path = dir.path().join("page_1.png");
        let img = RgbaImage::from_pixel(32, 32, Rgba([99, 102, 241, 255]));
        img.save(&img_path).unwrap();

        let cards = vec![CardSubmission {
            id: "1".to_string(),
            image_path: img_path.to_string_lossy().to_string(),
            image_name: "page_1.png".to_string(),
            front_text: "Question 1".to_string(),
            back_text: "Answer 1".to_string(),
            extra_text: None,
        }];

        let out = dir.path().join("deck.apkg");
        let summary = export_apkg_package(&cards, &AnkiOptions::default(), &out).unwrap();
        assert_eq!(summary.card_count, 1);
        assert!(out.is_file());
        assert!(summary.size_bytes > 500);
    }

    #[test]
    fn cancels_apkg_export_and_cleans_up_partial_files() {
        let dir = tempdir().unwrap();
        let img_path = dir.path().join("page_1.png");
        let img = RgbaImage::from_pixel(16, 16, Rgba([99, 102, 241, 255]));
        img.save(&img_path).unwrap();

        let cards = vec![
            CardSubmission {
                id: "1".to_string(),
                image_path: img_path.to_string_lossy().to_string(),
                image_name: "page_1.png".to_string(),
                front_text: "Q1".to_string(),
                back_text: "A1".to_string(),
                extra_text: None,
            },
            CardSubmission {
                id: "2".to_string(),
                image_path: img_path.to_string_lossy().to_string(),
                image_name: "page_2.png".to_string(),
                front_text: "Q2".to_string(),
                back_text: "A2".to_string(),
                extra_text: None,
            },
        ];

        let out = dir.path().join("cancelled.apkg");
        let cancel = CancelToken::new();
        let cancel_on_progress = cancel.clone();
        let res = export_apkg_package_with_cancel(
            &cards,
            &AnkiOptions::default(),
            &out,
            &cancel,
            move |_ev| cancel_on_progress.cancel(),
        );
        assert!(matches!(res, Err(PipelineError::Cancelled)));
        assert!(!out.exists(), "partial .apkg file should not exist after cancel");
        assert!(
            !out.with_extension("collection.anki2.tmp").exists(),
            "temporary sqlite file should be cleaned up after cancel"
        );
    }
}
