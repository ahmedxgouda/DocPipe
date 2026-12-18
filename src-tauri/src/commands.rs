use docpipe_core::anki_connect::AnkiConnectClient;
use docpipe_core::apkg::export_apkg_package;
use docpipe_core::image_ops::{load_page_image_from_file, transform_image_file};
use docpipe_core::markdown::{
    find_missing_images, markdown_to_html_document, render_markdown_to_pdf,
};
use docpipe_core::page_range::extract_sort_key;
use docpipe_core::pdf::{inspect_pdf, rasterize_pdf_streaming};
use docpipe_core::preferences;
use docpipe_core::{
    AnkiMetadata, AnkiOptions, AnkiPushSummary, AnkiStatus, ApkgExportSummary, CardSubmission,
    ImageOptions, ImageReadyEvent, ImageTransformOp, MarkdownOptions, MarkdownPdfResult, PageImage,
    PdfMetadata, PipelineStage, StageProgressEvent, UserPreferences,
};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

pub const EVENT_STAGE_PROGRESS: &str = "pipeline://stage-progress";
pub const EVENT_IMAGE_READY: &str = "pipeline://image-ready";

fn map_err<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

fn work_session_dir(prefix: &str) -> PathBuf {
    std::env::temp_dir()
        .join("docpipe-work")
        .join(format!("{prefix}-{}", Uuid::new_v4()))
}

#[tauri::command]
pub async fn check_anki_connection(url: Option<String>) -> Result<AnkiStatus, String> {
    let endpoint = url.unwrap_or_else(|| "http://127.0.0.1:8765".to_string());
    let client = AnkiConnectClient::new(endpoint);
    Ok(client.check_status().await)
}

#[tauri::command]
pub async fn get_anki_metadata(url: Option<String>) -> Result<AnkiMetadata, String> {
    let endpoint = url.unwrap_or_else(|| "http://127.0.0.1:8765".to_string());
    let client = AnkiConnectClient::new(endpoint);
    client.fetch_metadata().await.map_err(map_err)
}

#[tauri::command]
pub async fn create_anki_deck(deck_name: String, url: Option<String>) -> Result<i64, String> {
    let endpoint = url.unwrap_or_else(|| "http://127.0.0.1:8765".to_string());
    let client = AnkiConnectClient::new(endpoint);
    client.create_deck(&deck_name).await.map_err(map_err)
}

#[tauri::command]
pub async fn read_text_file(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || std::fs::read_to_string(&path).map_err(map_err))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn render_markdown_preview(
    markdown: String,
    options: MarkdownOptions,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || Ok(markdown_to_html_document(&markdown, &options)))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn check_missing_markdown_images(
    markdown: String,
    options: MarkdownOptions,
) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || Ok(find_missing_images(&markdown, &options)))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn export_markdown_to_pdf(
    app: AppHandle,
    markdown: String,
    options: MarkdownOptions,
    output_path: Option<String>,
) -> Result<MarkdownPdfResult, String> {
    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Markdown,
            status: "running".to_string(),
            current: 0,
            total: 1,
            percent: 20.0,
            message: "Compiling Markdown & theme stylesheet...".to_string(),
        },
    );

    let target_path = match output_path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => {
            let safe_title: String = options
                .title
                .chars()
                .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
                .collect();
            let stem = if safe_title.is_empty() {
                "study_notes".to_string()
            } else {
                safe_title
            };
            work_session_dir("md-pdf").join(format!("{stem}.pdf"))
        }
    };

    let app_clone = app.clone();
    let result = tokio::task::spawn_blocking(move || {
        let _ = app_clone.emit(
            EVENT_STAGE_PROGRESS,
            StageProgressEvent {
                stage: PipelineStage::Pdf,
                status: "running".to_string(),
                current: 0,
                total: 1,
                percent: 55.0,
                message: "Rendering paginated PDF document...".to_string(),
            },
        );
        render_markdown_to_pdf(&markdown, &options, &target_path).map_err(map_err)
    })
    .await
    .map_err(map_err)??;

    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Pdf,
            status: "completed".to_string(),
            current: 1,
            total: 1,
            percent: 100.0,
            message: format!(
                "Generated PDF ({} pages) via {}",
                result.page_count, result.engine_used
            ),
        },
    );

    Ok(result)
}

#[tauri::command]
pub async fn inspect_pdf_file(pdf_path: String) -> Result<PdfMetadata, String> {
    tokio::task::spawn_blocking(move || inspect_pdf(std::path::Path::new(&pdf_path)).map_err(map_err))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn rasterize_pdf_pages(
    app: AppHandle,
    pdf_path: String,
    page_range: String,
    options: ImageOptions,
) -> Result<Vec<PageImage>, String> {
    let out_dir = work_session_dir("pdf-pages");
    let app_prog = app.clone();
    let app_img = app.clone();

    tokio::task::spawn_blocking(move || {
        rasterize_pdf_streaming(
            std::path::Path::new(&pdf_path),
            &out_dir,
            &page_range,
            &options,
            move |ev| {
                let _ = app_prog.emit(EVENT_STAGE_PROGRESS, ev);
            },
            move |ev| {
                let _ = app_img.emit(EVENT_IMAGE_READY, ev);
            },
        )
        .map_err(map_err)
    })
    .await
    .map_err(map_err)?
}

#[tauri::command]
pub async fn import_image_files(
    app: AppHandle,
    paths: Vec<String>,
) -> Result<Vec<PageImage>, String> {
    let app_prog = app.clone();
    let app_img = app.clone();

    tokio::task::spawn_blocking(move || {
        let mut sorted_paths = paths;
        sorted_paths.sort_by_key(|p| {
            let name = std::path::Path::new(p)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(p);
            extract_sort_key(name)
        });

        let total = sorted_paths.len();
        let mut images = Vec::with_capacity(total);

        for (idx, p) in sorted_paths.iter().enumerate() {
            let _ = app_prog.emit(
                EVENT_STAGE_PROGRESS,
                StageProgressEvent {
                    stage: PipelineStage::Images,
                    status: "running".to_string(),
                    current: idx,
                    total,
                    percent: if total == 0 {
                        100.0
                    } else {
                        (idx as f32 / total as f32) * 100.0
                    },
                    message: format!("Importing image {}/{total}...", idx + 1),
                },
            );

            let page_img = load_page_image_from_file(
                std::path::Path::new(p),
                (idx + 1) as u32,
                None,
            )
            .map_err(map_err)?;

            let _ = app_img.emit(
                EVENT_IMAGE_READY,
                ImageReadyEvent {
                    image: page_img.clone(),
                    index: idx,
                    total,
                },
            );
            images.push(page_img);
        }

        let _ = app_prog.emit(
            EVENT_STAGE_PROGRESS,
            StageProgressEvent {
                stage: PipelineStage::Images,
                status: "completed".to_string(),
                current: total,
                total,
                percent: 100.0,
                message: format!("Imported {total} images"),
            },
        );

        Ok(images)
    })
    .await
    .map_err(map_err)?
}

#[tauri::command]
pub async fn transform_image(
    image_path: String,
    operation: ImageTransformOp,
) -> Result<PageImage, String> {
    tokio::task::spawn_blocking(move || {
        transform_image_file(std::path::Path::new(&image_path), operation).map_err(map_err)
    })
    .await
    .map_err(map_err)?
}

#[tauri::command]
pub async fn push_cards_to_anki(
    app: AppHandle,
    cards: Vec<CardSubmission>,
    options: AnkiOptions,
    url: Option<String>,
) -> Result<AnkiPushSummary, String> {
    let endpoint = url.unwrap_or_else(|| "http://127.0.0.1:8765".to_string());
    let client = AnkiConnectClient::new(endpoint);

    client
        .push_cards(&cards, &options, move |ev| {
            let _ = app.emit(EVENT_STAGE_PROGRESS, ev);
        })
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn export_cards_to_apkg(
    app: AppHandle,
    cards: Vec<CardSubmission>,
    options: AnkiOptions,
    output_path: String,
) -> Result<ApkgExportSummary, String> {
    let total = cards.len();
    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Anki,
            status: "running".to_string(),
            current: 0,
            total,
            percent: 35.0,
            message: format!("Packaging {total} cards into .apkg archive..."),
        },
    );

    let summary = tokio::task::spawn_blocking(move || {
        export_apkg_package(&cards, &options, std::path::Path::new(&output_path)).map_err(map_err)
    })
    .await
    .map_err(map_err)??;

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

#[tauri::command]
pub async fn load_user_preferences() -> Result<UserPreferences, String> {
    tokio::task::spawn_blocking(move || Ok(preferences::load_preferences()))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn save_user_preferences(prefs: UserPreferences) -> Result<(), String> {
    tokio::task::spawn_blocking(move || preferences::save_preferences(&prefs).map_err(map_err))
        .await
        .map_err(map_err)?
}
