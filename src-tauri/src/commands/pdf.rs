use super::cancel_state::{
    map_err, run_blocking_cancellable, work_session_dir, PipelineCancelState, EVENT_IMAGE_READY,
    EVENT_STAGE_PROGRESS,
};
use docpipe_core::pdf::{inspect_pdf, rasterize_pdf_streaming_with_cancel};
use docpipe_core::{ImageOptions, PageImage, PdfMetadata};
use tauri::{AppHandle, Emitter, State};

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
