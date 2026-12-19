use crate::cancel::CancelToken;
use crate::types::{
    AnkiMetadata, AnkiOptions, AnkiPushSummary, AnkiStatus, CardSubmission, PipelineError,
    PipelineStage, Result, StageProgressEvent,
};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

#[derive(Debug, Serialize)]
struct AnkiRequest {
    action: String,
    version: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    params: Option<Value>,
}

#[derive(Debug, Deserialize)]
struct AnkiResponse<T> {
    result: Option<T>,
    error: Option<String>,
}

#[derive(Clone)]
pub struct AnkiConnectClient {
    url: String,
    http: reqwest::Client,
}

impl AnkiConnectClient {
    pub fn new(url: impl Into<String>) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .connect_timeout(Duration::from_millis(1500))
            .build()
            .expect("reqwest client builds");
        Self {
            url: url.into(),
            http,
        }
    }

    async fn invoke<T: for<'de> Deserialize<'de>>(
        &self,
        action: &str,
        params: Option<Value>,
    ) -> Result<T> {
        let payload = AnkiRequest {
            action: action.to_string(),
            version: 6,
            params,
        };
        let resp = self.http.post(&self.url).json(&payload).send().await?;
        if !resp.status().is_success() {
            return Err(PipelineError::AnkiConnect(format!(
                "HTTP {} from AnkiConnect",
                resp.status()
            )));
        }
        let body: AnkiResponse<T> = resp.json().await?;
        if let Some(err) = body.error {
            return Err(PipelineError::AnkiConnect(err));
        }
        body.result
            .ok_or_else(|| PipelineError::AnkiConnect(format!("Empty result for action '{action}'")))
    }

    async fn invoke_cancellable<T: for<'de> Deserialize<'de>>(
        &self,
        action: &str,
        params: Option<Value>,
        cancel: &CancelToken,
    ) -> Result<T> {
        cancel.check()?;
        tokio::select! {
            biased;
            _ = cancel.wait_cancelled() => Err(PipelineError::Cancelled),
            res = self.invoke(action, params) => {
                cancel.check()?;
                res
            }
        }
    }

    /// Gracefully test whether AnkiConnect is reachable.
    pub async fn check_status(&self) -> AnkiStatus {
        match self.invoke::<u32>("version", None).await {
            Ok(version) => {
                let decks = self.invoke::<Vec<String>>("deckNames", None).await.unwrap_or_default();
                AnkiStatus {
                    connected: true,
                    version: Some(version),
                    deck_count: decks.len(),
                    error: None,
                }
            }
            Err(err) => AnkiStatus {
                connected: false,
                version: None,
                deck_count: 0,
                error: Some(err.to_string()),
            },
        }
    }

    /// Fetch decks, note types (models), and each model's field names.
    pub async fn fetch_metadata(&self) -> Result<AnkiMetadata> {
        let mut decks: Vec<String> = self.invoke("deckNames", None).await?;
        decks.sort();
        let mut models: Vec<String> = self.invoke("modelNames", None).await?;
        models.sort();

        let mut model_fields = HashMap::new();
        for model in &models {
            if let Ok(fields) = self
                .invoke::<Vec<String>>("modelFieldNames", Some(json!({ "modelName": model })))
                .await
            {
                model_fields.insert(model.clone(), fields);
            }
        }

        Ok(AnkiMetadata {
            decks,
            models,
            model_fields,
        })
    }

    pub async fn create_deck(&self, deck_name: &str) -> Result<i64> {
        self.invoke("createDeck", Some(json!({ "deck": deck_name })))
            .await
    }

    pub async fn store_media_file(&self, filename: &str, data_base64: &str) -> Result<String> {
        self.invoke(
            "storeMediaFile",
            Some(json!({
                "filename": filename,
                "data": data_base64,
            })),
        )
        .await
    }

    /// Upload media files via `storeMediaFile` and create notes via `addNotes`,
    /// preserving SHA-1 content-addressed media names and duplicate protection from `anki-automation.py`.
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
                message: format!("Uploading media {}/{} ({})...", idx + 1, total, card.image_name),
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

        // Batch create via `addNotes`; AnkiConnect returns a Vec<Option<i64>>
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
                // Fallback to per-note insertion so we report granular errors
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

pub fn content_addressed_filename(original_name: &str, bytes: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(bytes);
    let digest = hex::encode(hasher.finalize());
    let short_hash = &digest[..12];

    let path = Path::new(original_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("card");
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png");

    format!("{stem}-{short_hash}.{ext}")
}

pub fn build_note_fields(
    card: &CardSubmission,
    opts: &AnkiOptions,
    media_filename: &str,
) -> HashMap<String, String> {
    let mut fields = HashMap::new();
    let img_tag = format!(r#"<img src="{media_filename}" />"#);

    let marker = if opts.embed_dedupe_marker {
        let escaped = html_escape(&format!("{}/{}", opts.deck_name, card.image_name));
        format!(r#"<span style="display:none">{escaped}</span>"#)
    } else {
        String::new()
    };

    let image_field = &opts.field_mapping.image_field;
    let prompt_field = &opts.field_mapping.prompt_field;

    // Seed Front/Back text
    let front_html = nl2br(&card.front_text);
    let back_html = nl2br(&card.back_text);

    if image_field == prompt_field {
        let combined = join_non_empty(&[&marker, &front_html, &img_tag, &back_html]);
        fields.insert(image_field.clone(), combined);
    } else {
        let img_side_text = if image_field.eq_ignore_ascii_case("front") {
            &front_html
        } else {
            &back_html
        };
        let prompt_side_text = if prompt_field.eq_ignore_ascii_case("front") {
            &front_html
        } else {
            &back_html
        };

        fields.insert(
            image_field.clone(),
            join_non_empty(&[&marker, img_side_text, &img_tag]),
        );
        fields.insert(prompt_field.clone(), prompt_side_text.clone());
    }

    if let Some(ref extra_name) = opts.field_mapping.extra_field {
        if !extra_name.is_empty() && extra_name != image_field && extra_name != prompt_field {
            if let Some(ref extra_val) = card.extra_text {
                fields.insert(extra_name.clone(), nl2br(extra_val));
            }
        }
    }

    fields
}

fn join_non_empty(parts: &[&str]) -> String {
    parts
        .iter()
        .copied()
        .filter(|s| !s.trim().is_empty())
        .collect::<Vec<_>>()
        .join("<br/>")
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn nl2br(s: &str) -> String {
    if s.trim().is_empty() {
        return String::new();
    }
    html_escape(s.trim()).replace('\n', "<br/>")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_filename_deterministically() {
        let name = content_addressed_filename("page_1.png", b"sample-bytes");
        assert!(name.starts_with("page_1-"));
        assert!(name.ends_with(".png"));
        assert_eq!(name.len(), "page_1-".len() + 12 + ".png".len());
    }
}
