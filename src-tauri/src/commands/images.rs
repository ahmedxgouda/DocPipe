use super::cancel_state::{
    map_err, run_blocking_cancellable, PipelineCancelState, EVENT_IMAGE_READY, EVENT_STAGE_PROGRESS,
};
use docpipe_core::image_ops::{
    encode_image_file_preview_data_url, load_page_image_from_file, transform_image_file,
};
use docpipe_core::page_range::extract_sort_key;
use docpipe_core::{
    ImageReadyEvent, ImageTransformOp, PageImage, PipelineStage, StageProgressEvent,
};
use tauri::{AppHandle, Emitter, State};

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
        let img =
            transform_image_file(std::path::Path::new(&image_path), operation).map_err(map_err)?;
        worker_token.check().map_err(map_err)?;
        Ok(img)
    })
    .await
}

#[tauri::command]
pub async fn read_image_data_url(path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        encode_image_file_preview_data_url(std::path::Path::new(&path), 1400).map_err(map_err)
    })
    .await
    .map_err(map_err)?
}
