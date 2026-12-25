use crate::cancel::CancelToken;
use crate::types::{AnkiMetadata, AnkiStatus, PipelineError, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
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

    pub(super) async fn invoke<T: for<'de> Deserialize<'de>>(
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
        body.result.ok_or_else(|| {
            PipelineError::AnkiConnect(format!("Empty result for action '{action}'"))
        })
    }

    pub(super) async fn invoke_cancellable<T: for<'de> Deserialize<'de>>(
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
                let decks = self
                    .invoke::<Vec<String>>("deckNames", None)
                    .await
                    .unwrap_or_default();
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
}
