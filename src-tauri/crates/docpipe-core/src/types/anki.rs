use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FieldMapping {
    pub image_field: String,
    pub prompt_field: String,
    pub extra_field: Option<String>,
}

impl Default for FieldMapping {
    fn default() -> Self {
        Self {
            image_field: "Front".to_string(),
            prompt_field: "Back".to_string(),
            extra_field: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiOptions {
    pub deck_name: String,
    pub model_name: String,
    pub field_mapping: FieldMapping,
    pub tags: Vec<String>,
    pub allow_duplicate: bool,
    pub embed_dedupe_marker: bool,
}

impl Default for AnkiOptions {
    fn default() -> Self {
        Self {
            deck_name: "Default".to_string(),
            model_name: "Basic".to_string(),
            field_mapping: FieldMapping::default(),
            tags: vec!["image-note".to_string()],
            allow_duplicate: false,
            embed_dedupe_marker: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardSubmission {
    pub id: String,
    pub image_path: String,
    pub image_name: String,
    pub front_text: String,
    pub back_text: String,
    pub extra_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiStatus {
    pub connected: bool,
    pub version: Option<u32>,
    pub deck_count: usize,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiMetadata {
    pub decks: Vec<String>,
    pub models: Vec<String>,
    pub model_fields: HashMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiPushSummary {
    pub added: usize,
    pub skipped_duplicates: usize,
    pub failed: usize,
    pub errors: Vec<String>,
    pub deck_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApkgExportSummary {
    pub output_path: String,
    pub card_count: usize,
    pub size_bytes: u64,
    pub deck_name: String,
}
