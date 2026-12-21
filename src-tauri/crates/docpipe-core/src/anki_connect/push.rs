use super::client::AnkiConnectClient;
use super::note_builder::{build_note_fields, content_addressed_filename};
use crate::cancel::CancelToken;
use crate::types::{
    AnkiOptions, AnkiPushSummary, CardSubmission, PipelineError, PipelineStage, Result,
    StageProgressEvent,
};
use base64::Engine;
use serde_json::json;

impl AnkiConnectClient {
    /// Upload media files via `storeMediaFile` and create notes via `addNotes`,
    /// preserving SHA-1 content-addressed media names and duplicate protection.
    pub async fn push_cards<FProg>(
        &self,
        cards: &[CardSubmission],
        opts: &AnkiOptions,
        on_progress: FProg,
    ) -> Result<AnkiPushSummary>
    where
        FProg: FnMut(StageProgressEvent),
    {
        self.push_cards_with_cancel(cards, opts, &CancelToken::new(), on_progress)
            .await
    }

    /// Upload media files and create notes while cooperatively checking `cancel` between and during HTTP calls.
    pub async fn push_cards_with_cancel<FProg>(
        &self,
        cards: &[CardSubmission],
        opts: &AnkiOptions,
        cancel: &CancelToken,
        mut on_progress: FProg,
    ) -> Result<AnkiPushSummary>
    where
        FProg: FnMut(StageProgressEvent),
    {
        cancel.check()?;
        if cards.is_empty() {
            return Ok(AnkiPushSummary {
                added: 0,
                skipped_duplicates: 0,
                failed: 0,
                errors: Vec::new(),
                deck_name: opts.deck_name.clone(),
            });
        }

        let total = cards.len();
        on_progress(StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "running".to_string(),
            current: 0,
            total,
            percent: 5.0,
            message: format!("Ensuring deck '{}' exists...", opts.deck_name),
        });

        let _: i64 = self
            .invoke_cancellable(
                "createDeck",
                Some(json!({ "deck": opts.deck_name })),
                cancel,
            )
            .await?;

        let mut notes_payload = Vec::with_capacity(total);

        for (idx, card) in cards.iter().enumerate() {
            cancel.check()?;
            on_progress(StageProgressEvent {
                stage: PipelineStage::Anki,
                status: "running".to_string(),
                current: idx,
                total,
                percent: 10.0 + (idx as f32 / total as f32) * 65.0,
                message: format!(
                    "Uploading media {}/{} ({})...",
                    idx + 1,
                    total,
                    card.image_name
                ),
            });

            let img_bytes = std::fs::read(&card.image_path)?;
            cancel.check()?;
            let hashed_filename = content_addressed_filename(&card.image_name, &img_bytes);
            let b64 = base64::engine::general_purpose::STANDARD.encode(&img_bytes);
            let _: String = self
                .invoke_cancellable(
                    "storeMediaFile",
                    Some(json!({
                        "filename": hashed_filename,
                        "data": b64,
                    })),
                    cancel,
                )
                .await?;

            let fields = build_note_fields(card, opts, &hashed_filename);
            notes_payload.push(json!({
                "deckName": opts.deck_name,
                "modelName": opts.model_name,
                "fields": fields,
                "tags": opts.tags,
                "options": {
                    "allowDuplicate": opts.allow_duplicate
                }
            }));
        }

        cancel.check()?;
        on_progress(StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "running".to_string(),
            current: total,
            total,
            percent: 85.0,
            message: format!("Adding {total} notes to '{}'...", opts.deck_name),
        });

        let mut added = 0usize;
        let mut skipped_duplicates = 0usize;
        let mut failed = 0usize;
        let mut errors = Vec::new();

        match self
            .invoke_cancellable::<Vec<Option<i64>>>(
                "addNotes",
                Some(json!({ "notes": notes_payload })),
                cancel,
            )
            .await
        {
            Ok(ids) => {
                for (i, id_opt) in ids.into_iter().enumerate() {
                    if id_opt.is_some() {
                        added += 1;
                    } else {
                        skipped_duplicates += 1;
                        if let Some(c) = cards.get(i) {
                            errors.push(format!("Skipped duplicate: {}", c.image_name));
                        }
                    }
                }
            }
            Err(PipelineError::Cancelled) => return Err(PipelineError::Cancelled),
            Err(batch_err) => {
                for (i, note) in notes_payload.into_iter().enumerate() {
                    cancel.check()?;
                    match self
                        .invoke_cancellable::<i64>("addNote", Some(json!({ "note": note })), cancel)
                        .await
                    {
                        Ok(_) => added += 1,
                        Err(PipelineError::Cancelled) => return Err(PipelineError::Cancelled),
                        Err(e) => {
                            let msg = e.to_string();
                            if msg.to_lowercase().contains("duplicate") {
                                skipped_duplicates += 1;
                            } else {
                                failed += 1;
                                errors.push(format!(
                                    "Card {} ({}): {msg}",
                                    i + 1,
                                    cards[i].image_name
                                ));
                            }
                        }
                    }
                }
                if added == 0 && skipped_duplicates == 0 && errors.is_empty() {
                    return Err(batch_err);
                }
            }
        }

        cancel.check()?;
        on_progress(StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "completed".to_string(),
            current: total,
            total,
            percent: 100.0,
            message: format!(
                "Pushed {added} cards ({skipped_duplicates} duplicates skipped)"
            ),
        });

        Ok(AnkiPushSummary {
            added,
            skipped_duplicates,
            failed,
            errors,
            deck_name: opts.deck_name.clone(),
        })
    }
}
