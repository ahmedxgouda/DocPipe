use docpipe_core::anki_connect::AnkiConnectClient;
use docpipe_core::apkg::export_apkg_package_with_cancel;
use docpipe_core::image_ops::{load_page_image_from_file, transform_image_file};
use docpipe_core::markdown::{
    find_missing_images, markdown_to_html_document, render_markdown_to_pdf_with_cancel,
};
use docpipe_core::page_range::extract_sort_key;
use docpipe_core::pdf::{inspect_pdf, rasterize_pdf_streaming_with_cancel};
use docpipe_core::preferences;
use docpipe_core::typst_engine::measure_markdown_layout as core_measure_markdown_layout;
use docpipe_core::{
    AnkiMetadata, AnkiOptions, AnkiPushSummary, AnkiStatus, ApkgExportSummary, CancelToken,
    CardSubmission, ImageOptions, ImageReadyEvent, ImageTransformOp, MarkdownLayoutMetrics,
    MarkdownOptions, MarkdownPdfResult, PageImage, PdfMetadata, PipelineError, PipelineStage,
    StageProgressEvent, UserPreferences,
};
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use uuid::Uuid;

pub const EVENT_STAGE_PROGRESS: &str = "pipeline://stage-progress";
pub const EVENT_IMAGE_READY: &str = "pipeline://image-ready";

const MAX_RECENT_CANCELLED_IDS: usize = 64;

#[derive(Default)]
struct CancelRegistry {
    next_reg_id: u64,
    active: HashMap<u64, (String, CancelToken)>,
    cancelled_order: VecDeque<String>,
    cancelled_set: HashSet<String>,
}

impl CancelRegistry {
    fn remember_cancelled(&mut self, run_id: String) {
        if self.cancelled_set.insert(run_id.clone()) {
            self.cancelled_order.push_back(run_id);
            while self.cancelled_order.len() > MAX_RECENT_CANCELLED_IDS {
                if let Some(oldest) = self.cancelled_order.pop_front() {
                    self.cancelled_set.remove(&oldest);
                }
            }
        }
    }
}

/// Tauri-managed registry tracking active pipeline runs so any running pipe can be cancelled race-free.
#[derive(Clone, Default)]
pub struct PipelineCancelState {
    inner: Arc<Mutex<CancelRegistry>>,
}

struct CancelGuard {
    state: PipelineCancelState,
    reg_id: u64,
    token: CancelToken,
}

impl CancelGuard {
    fn token(&self) -> CancelToken {
        self.token.clone()
    }
}

impl Drop for CancelGuard {
    fn drop(&mut self) {
        if let Ok(mut reg) = self.state.inner.lock() {
            reg.active.remove(&self.reg_id);
        }
    }
}

impl PipelineCancelState {
    fn register(&self, run_id: Option<String>) -> CancelGuard {
        let key = run_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| Uuid::new_v4().to_string());

        let token = CancelToken::new();
        let mut reg_id = 0;

        if let Ok(mut reg) = self.inner.lock() {
            reg.next_reg_id = reg.next_reg_id.wrapping_add(1);
            reg_id = reg.next_reg_id;
            if reg.cancelled_set.contains(&key) {
                token.cancel();
            } else {
                reg.active.insert(reg_id, (key, token.clone()));
            }
        }

        CancelGuard {
            state: self.clone(),
            reg_id,
            token,
        }
    }

    pub fn cancel(&self, run_id: Option<String>) -> bool {
        let target = run_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let mut cancelled_any = false;
        if let Ok(mut reg) = self.inner.lock() {
            match target {
                Some(id) => {
                    reg.remember_cancelled(id.clone());
                    for (k, tok) in reg.active.values() {
                        if k == &id {
                            tok.cancel();
                            cancelled_any = true;
                        }
                    }
                }
                None => {
                    let keys: Vec<String> = reg
                        .active
                        .values()
                        .map(|(k, tok)| {
                            tok.cancel();
                            cancelled_any = true;
                            k.clone()
                        })
                        .collect();
                    for k in keys {
                        reg.remember_cancelled(k);
                    }
                }
            }
        }
        cancelled_any
    }
}

fn map_err<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

fn cancelled_err() -> String {
    PipelineError::Cancelled.to_string()
}

/// Run a blocking pipeline task on Tokio's blocking pool while racing against `token.wait_cancelled()`,
/// so the command returns immediately to the UI upon cancellation while the worker exits at its next checkpoint.
async fn run_blocking_cancellable<T, F>(
    token: CancelToken,
    task: F,
) -> std::result::Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(CancelToken) -> std::result::Result<T, String> + Send + 'static,
{
    if token.is_cancelled() {
        return Err(cancelled_err());
    }
    let worker_token = token.clone();
    let handle = tokio::task::spawn_blocking(move || task(worker_token));
    tokio::pin!(handle);
    tokio::select! {
        biased;
        _ = token.wait_cancelled() => Err(cancelled_err()),
        res = &mut handle => {
            if token.is_cancelled() {
                Err(cancelled_err())
            } else {
                res.map_err(map_err)?
            }
        }
    }
}

fn work_session_dir(prefix: &str) -> PathBuf {
    std::env::temp_dir()
        .join("docpipe-work")
        .join(format!("{prefix}-{}", Uuid::new_v4()))
}

#[tauri::command]
pub fn cancel_pipeline(
    cancel_state: State<'_, PipelineCancelState>,
    run_id: Option<String>,
) -> bool {
    cancel_state.cancel(run_id)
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
pub async fn measure_markdown_layout(
    markdown: String,
    options: MarkdownOptions,
) -> Result<MarkdownLayoutMetrics, String> {
    tokio::task::spawn_blocking(move || {
        core_measure_markdown_layout(&markdown, &options).map_err(map_err)
    })
    .await
    .map_err(map_err)?
}

struct PdfProgressState {
    stage: PipelineStage,
    current: usize,
    total: usize,
    percent: f32,
    cap: f32,
    message: String,
    done: bool,
}

fn phase_cap_for_percent(pct: f32) -> f32 {
    if pct < 20.0 {
        20.0
    } else if pct < 37.0 {
        36.0
    } else if pct < 71.0 {
        70.0
    } else if pct < 87.0 {
        86.0
    } else if pct < 92.0 {
        91.0
    } else {
        98.0
    }
}

#[tauri::command]
pub async fn export_markdown_to_pdf(
    app: AppHandle,
    cancel_state: State<'_, PipelineCancelState>,
    markdown: String,
    options: MarkdownOptions,
    output_path: Option<String>,
    run_id: Option<String>,
) -> Result<MarkdownPdfResult, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    if token.is_cancelled() {
        return Err(cancelled_err());
    }

    let target_path = match output_path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => {
            let safe_title: String = options
                .title
                .chars()
                .map(|c| {
                    if c.is_alphanumeric() || c == '-' || c == '_' {
                        c
                    } else {
                        '_'
                    }
                })
                .collect();
            let stem = if safe_title.is_empty() {
                "study_notes".to_string()
            } else {
                safe_title
            };
            work_session_dir("md-pdf").join(format!("{stem}.pdf"))
        }
    };

    let progress_state = Arc::new(Mutex::new(PdfProgressState {
        stage: PipelineStage::Markdown,
        current: 0,
        total: 6,
        percent: 8.0,
        cap: 20.0,
        message: "Compiling Markdown & theme stylesheet...".to_string(),
        done: false,
    }));

    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Markdown,
            status: "running".to_string(),
            current: 0,
            total: 6,
            percent: 8.0,
            message: "Compiling Markdown & theme stylesheet...".to_string(),
        },
    );

    // Smoothly advance percentage within the active Typst/PDF phase so large documents never look frozen
    let ticker_state = Arc::clone(&progress_state);
    let ticker_app = app.clone();
    let ticker_token = token.clone();
    let ticker = tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_millis(140));
        interval.tick().await;
        loop {
            tokio::select! {
                biased;
                _ = ticker_token.wait_cancelled() => break,
                _ = interval.tick() => {}
            }
            if ticker_token.is_cancelled() {
                break;
            }
            let next_ev = {
                let mut st = match ticker_state.lock() {
                    Ok(g) => g,
                    Err(_) => break,
                };
                if st.done {
                    break;
                }
                if st.percent < st.cap {
                    let step = ((st.cap - st.percent) * 0.18).clamp(1.0, 3.0);
                    st.percent = (st.percent + step).min(st.cap);
                    Some(StageProgressEvent {
                        stage: st.stage,
                        status: "running".to_string(),
                        current: st.current,
                        total: st.total,
                        percent: st.percent,
                        message: st.message.clone(),
                    })
                } else {
                    None
                }
            };
            if let Some(ev) = next_ev {
                if !ticker_token.is_cancelled() {
                    let _ = ticker_app.emit(EVENT_STAGE_PROGRESS, ev);
                }
            }
        }
    });

    let app_clone = app.clone();
    let cb_state = Arc::clone(&progress_state);
    let render_res = run_blocking_cancellable(token.clone(), move |worker_token| {
        let cb_token = worker_token.clone();
        render_markdown_to_pdf_with_cancel(
            &markdown,
            &options,
            &target_path,
            &worker_token,
            move |mut ev| {
                if cb_token.is_cancelled() {
                    return;
                }
                let should_emit = if let Ok(mut st) = cb_state.lock() {
                    if st.done {
                        false
                    } else {
                        st.stage = ev.stage;
                        st.current = ev.current;
                        st.total = ev.total;
                        st.percent = st.percent.max(ev.percent);
                        st.cap = phase_cap_for_percent(ev.percent).max(st.percent);
                        st.message = ev.message.clone();
                        ev.percent = st.percent;
                        true
                    }
                } else {
                    true
                };
                if should_emit && !cb_token.is_cancelled() {
                    let _ = app_clone.emit(EVENT_STAGE_PROGRESS, ev);
                }
            },
        )
        .map_err(map_err)
    })
    .await;

    if let Ok(mut st) = progress_state.lock() {
        st.done = true;
    }
    ticker.abort();

    let result = render_res?;

    if token.is_cancelled() {
        return Err(cancelled_err());
    }

    let _ = app.emit(
        EVENT_STAGE_PROGRESS,
        StageProgressEvent {
            stage: PipelineStage::Pdf,
            status: "completed".to_string(),
            current: 6,
            total: 6,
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
pub async fn inspect_pdf_file(
    cancel_state: State<'_, PipelineCancelState>,
    pdf_path: String,
    run_id: Option<String>,
) -> Result<PdfMetadata, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    run_blocking_cancellable(token, move |worker_token| {
        worker_token.check().map_err(map_err)?;
        let meta = inspect_pdf(std::path::Path::new(&pdf_path)).map_err(map_err)?;
        worker_token.check().map_err(map_err)?;
        Ok(meta)
    })
    .await
}

#[tauri::command]
pub async fn rasterize_pdf_pages(
    app: AppHandle,
    cancel_state: State<'_, PipelineCancelState>,
    pdf_path: String,
    page_range: String,
    options: ImageOptions,
    run_id: Option<String>,
) -> Result<Vec<PageImage>, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    let out_dir = work_session_dir("pdf-pages");
    let app_prog = app.clone();
    let app_img = app.clone();

    run_blocking_cancellable(token, move |worker_token| {
        let prog_token = worker_token.clone();
        let img_token = worker_token.clone();
        rasterize_pdf_streaming_with_cancel(
            std::path::Path::new(&pdf_path),
            &out_dir,
            &page_range,
            &options,
            &worker_token,
            move |ev| {
                if !prog_token.is_cancelled() {
                    let _ = app_prog.emit(EVENT_STAGE_PROGRESS, ev);
                }
            },
            move |ev| {
                if !img_token.is_cancelled() {
                    let _ = app_img.emit(EVENT_IMAGE_READY, ev);
                }
            },
        )
        .map_err(map_err)
    })
    .await
}

#[tauri::command]
pub async fn import_image_files(
    app: AppHandle,
    cancel_state: State<'_, PipelineCancelState>,
    paths: Vec<String>,
    run_id: Option<String>,
) -> Result<Vec<PageImage>, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    let app_prog = app.clone();
    let app_img = app.clone();

    run_blocking_cancellable(token, move |worker_token| {
        worker_token.check().map_err(map_err)?;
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
            worker_token.check().map_err(map_err)?;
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

            let page_img =
                load_page_image_from_file(std::path::Path::new(p), (idx + 1) as u32, None)
                    .map_err(map_err)?;

            worker_token.check().map_err(map_err)?;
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

        worker_token.check().map_err(map_err)?;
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
}

#[tauri::command]
pub async fn transform_image(
    cancel_state: State<'_, PipelineCancelState>,
    image_path: String,
    operation: ImageTransformOp,
    run_id: Option<String>,
) -> Result<PageImage, String> {
    let guard = cancel_state.register(run_id);
    let token = guard.token();
    run_blocking_cancellable(token, move |worker_token| {
        worker_token.check().map_err(map_err)?;
        let img = transform_image_file(std::path::Path::new(&image_path), operation)
            .map_err(map_err)?;
        worker_token.check().map_err(map_err)?;
        Ok(img)
    })
    .await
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
    let endpoint = url.unwrap_or_else(|| "http://127.0.0.1:8765".to_string());
    let client = AnkiConnectClient::new(endpoint);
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
