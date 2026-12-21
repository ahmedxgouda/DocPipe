use super::cancel_state::{
    cancelled_err, map_err, run_blocking_cancellable, PipelineCancelState, EVENT_STAGE_PROGRESS,
};
use docpipe_core::anki_connect::AnkiConnectClient;
use docpipe_core::apkg::export_apkg_package_with_cancel;
use docpipe_core::{
    AnkiMetadata, AnkiOptions, AnkiPushSummary, AnkiStatus, ApkgExportSummary, CardSubmission,
    PipelineStage, StageProgressEvent,
};
use tauri::{AppHandle, Emitter, State};

const DEFAULT_ANKI_CONNECT_URL: &str = "http://127.0.0.1:8765";

fn anki_client(url: Option<String>) -> AnkiConnectClient {
    AnkiConnectClient::new(url.unwrap_or_else(|| DEFAULT_ANKI_CONNECT_URL.to_string()))
}

#[tauri::command]
pub async fn check_anki_connection(url: Option<String>) -> Result<AnkiStatus, String> {
    Ok(anki_client(url).check_status().await)
}

#[tauri::command]
pub async fn get_anki_metadata(url: Option<String>) -> Result<AnkiMetadata, String> {
    anki_client(url).fetch_metadata().await.map_err(map_err)
}

#[tauri::command]
pub async fn create_anki_deck(deck_name: String, url: Option<String>) -> Result<i64, String> {
    anki_client(url)
        .create_deck(&deck_name)
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn push_cards_to_anki(
    app: AppHandle,
    cancel_state: State<'_, PipelineCancelState>,
    cards: Vec<CardSubmission>,
    options: AnkiOptions,
    url: Option<String>,
    run_id: Option<String>,
) -> Result<AnkiPushSummary, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    let client = anki_client(url);
    let prog_token = token.clone();

    client
        .push_cards_with_cancel(&cards, &options, &token, move |ev| {
            if !prog_token.is_cancelled() {
                let _ = app.emit(EVENT_STAGE_PROGRESS, ev);
            }
        })
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn export_cards_to_apkg(
    app: AppHandle,
    cancel_state: State<'_, PipelineCancelState>,
    cards: Vec<CardSubmission>,
    options: AnkiOptions,
    output_path: String,
    run_id: Option<String>,
) -> Result<ApkgExportSummary, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    if token.is_cancelled() {
        return Err(cancelled_err());
    }

    let total = cards.len();
    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "running".to_string(),
            current: 0,
            total,
            percent: 5.0,
            message: format!("Packaging {total} cards into .apkg archive..."),
        },
    );

    let app_prog = app.clone();
    let summary = run_blocking_cancellable(token.clone(), move |worker_token| {
        let prog_token = worker_token.clone();
        export_apkg_package_with_cancel(
            &cards,
            &options,
            std::path::Path::new(&output_path),
            &worker_token,
            move |ev| {
                if !prog_token.is_cancelled() {
                    let _ = app_prog.emit(EVENT_STAGE_PROGRESS, ev);
                }
            },
        )
        .map_err(map_err)
    })
    .await?;

    if token.is_cancelled() {
        return Err(cancelled_err());
    }

    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "completed".to_string(),
            current: total,
            total,
            percent: 100.0,
            message: format!("Exported {} cards to .apkg", summary.card_count),
        },
    );

    Ok(summary)
}
