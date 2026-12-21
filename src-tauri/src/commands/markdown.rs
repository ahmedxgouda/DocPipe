use super::cancel_state::{
    cancelled_err, map_err, run_blocking_cancellable, work_session_dir, PipelineCancelState,
    EVENT_STAGE_PROGRESS,
};
use docpipe_core::markdown::{
    find_missing_images, markdown_to_html_document, render_markdown_to_pdf_with_cancel,
};
use docpipe_core::typst_engine::measure_markdown_layout as core_measure_markdown_layout;
use docpipe_core::{
    MarkdownLayoutMetrics, MarkdownOptions, MarkdownPdfResult, PipelineStage, StageProgressEvent,
};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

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

fn resolve_pdf_target_path(output_path: Option<String>, title: &str) -> PathBuf {
    match output_path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => {
            let safe_title: String = title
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

    let target_path = resolve_pdf_target_path(output_path, &options.title);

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
