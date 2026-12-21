use crate::cancel::CancelToken;
use crate::image_ops::{
    encode_thumbnail_data_url, save_processed_image, DEFAULT_THUMBNAIL_MAX_DIM,
};
use crate::page_range::parse_page_range;
use crate::types::{
    ImageOptions, ImageReadyEvent, PageImage, PipelineError, PipelineStage, Result,
    StageProgressEvent,
};
use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::Pdf;
use hayro::vello_cpu::color::palette::css::WHITE;
use hayro::{PixmapSettings, RenderCache, RenderSettings};
use image::{DynamicImage, RgbaImage};
use std::path::Path;
use std::sync::Arc;
use uuid::Uuid;

/// Rasterize selected pages of a PDF in 100% pure Rust via `hayro` + `image` (no `pdftoppm` CLI!),
/// streaming progress and thumbnails after every page.
pub fn rasterize_pdf_streaming<FProg, FImg>(
    pdf_path: &Path,
    output_dir: &Path,
    page_range_expr: &str,
    opts: &ImageOptions,
    on_progress: FProg,
    on_image_ready: FImg,
) -> Result<Vec<PageImage>>
where
    FProg: FnMut(StageProgressEvent),
    FImg: FnMut(ImageReadyEvent),
{
    rasterize_pdf_streaming_with_cancel(
        pdf_path,
        output_dir,
        page_range_expr,
        opts,
        &CancelToken::new(),
        on_progress,
        on_image_ready,
    )
}

/// Rasterize selected pages of a PDF while cooperatively checking `cancel` before and after each page.
pub fn rasterize_pdf_streaming_with_cancel<FProg, FImg>(
    pdf_path: &Path,
    output_dir: &Path,
    page_range_expr: &str,
    opts: &ImageOptions,
    cancel: &CancelToken,
    mut on_progress: FProg,
    mut on_image_ready: FImg,
) -> Result<Vec<PageImage>>
where
    FProg: FnMut(StageProgressEvent),
    FImg: FnMut(ImageReadyEvent),
{
    cancel.check()?;
    if !pdf_path.is_file() {
        return Err(PipelineError::PdfRaster(format!(
            "PDF file not found: {}",
            pdf_path.display()
        )));
    }

    let bytes = std::fs::read(pdf_path)?;
    cancel.check()?;
    let pdf = Pdf::new(Arc::new(bytes))
        .map_err(|e| PipelineError::PdfRaster(format!("Failed to parse PDF: {e:?}")))?;
    cancel.check()?;

    let pdf_pages = pdf.pages();
    let total_pdf_pages = pdf_pages.len() as u32;
    let selected_pages = parse_page_range(page_range_expr, total_pdf_pages)?;
    let total = selected_pages.len();

    std::fs::create_dir_all(output_dir)?;

    let scale = (opts.dpi.clamp(72, 600) as f32) / 72.0;
    let cache = RenderCache::new();
    let interpreter_settings = InterpreterSettings::default();
    let render_settings = RenderSettings::default();
    let pixmap_settings = PixmapSettings {
        x_scale: scale,
        y_scale: scale,
        bg_color: WHITE,
    };

    let mut results = Vec::with_capacity(total);

    for (idx, &page_num) in selected_pages.iter().enumerate() {
        cancel.check()?;
        on_progress(StageProgressEvent {
            stage: PipelineStage::Images,
            status: "running".to_string(),
            current: idx,
            total,
            percent: if total == 0 {
                100.0
            } else {
                (idx as f32 / total as f32) * 100.0
            },
            message: format!(
                "Rendering page {page_num} of {total_pdf_pages} ({} DPI, pure Rust)...",
                opts.dpi
            ),
        });

        let page_index = (page_num - 1) as usize;
        let page = pdf_pages
            .get(page_index)
            .ok_or_else(|| PipelineError::PdfRaster(format!("Page {page_num} out of bounds")))?;

        let pixmap = hayro::render(
            page,
            &cache,
            &interpreter_settings,
            &render_settings,
            &pixmap_settings,
        );
        cancel.check()?;

        let pw = pixmap.width() as u32;
        let ph = pixmap.height() as u32;
        let rgba_bytes = pixmap.data_as_u8_slice().to_vec();
        let rgba_img = RgbaImage::from_raw(pw, ph, rgba_bytes).ok_or_else(|| {
            PipelineError::ImageProcess(format!("Invalid pixmap buffer on page {page_num}"))
        })?;
        let decoded = DynamicImage::ImageRgba8(rgba_img);

        let final_name = format!("page_{:03}.{}", page_num, opts.format.extension());
        let final_path = output_dir.join(&final_name);

        let (width, height, size_bytes) = save_processed_image(&decoded, &final_path, opts)?;
        let thumbnail_data_url = encode_thumbnail_data_url(&decoded, DEFAULT_THUMBNAIL_MAX_DIM)?;
        cancel.check()?;

        let page_img = PageImage {
            id: Uuid::new_v4().to_string(),
            page_number: page_num,
            name: final_name,
            path: final_path.to_string_lossy().to_string(),
            thumbnail_data_url,
            width,
            height,
            size_bytes,
            format: opts.format,
            dpi: Some(opts.dpi),
            rotation: 0,
            cropped: false,
        };

        on_image_ready(ImageReadyEvent {
            image: page_img.clone(),
            index: idx,
            total,
        });

        results.push(page_img);
    }

    cancel.check()?;
    on_progress(StageProgressEvent {
        stage: PipelineStage::Images,
        status: "completed".to_string(),
        current: total,
        total,
        percent: 100.0,
        message: format!("Rendered {total} pages at {} DPI", opts.dpi),
    });

    Ok(results)
}
