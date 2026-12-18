use crate::image_ops::{encode_thumbnail_data_url, save_processed_image};
use crate::page_range::parse_page_range;
use crate::types::{
    ImageOptions, ImageReadyEvent, PageImage, PdfMetadata, PipelineError, PipelineStage, Result,
    StageProgressEvent,
};
use std::path::Path;
use std::process::Command;
use uuid::Uuid;

/// Inspect a PDF file using `pdfinfo` (Poppler) to get exact page count and title.
pub fn inspect_pdf(pdf_path: &Path) -> Result<PdfMetadata> {
    if !pdf_path.is_file() {
        return Err(PipelineError::PdfRaster(format!(
            "PDF file not found: {}",
            pdf_path.display()
        )));
    }

    let file_size_bytes = std::fs::metadata(pdf_path)?.len();
    let file_name = pdf_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document.pdf")
        .to_string();

    let output = Command::new("pdfinfo").arg(pdf_path).output().map_err(|e| {
        PipelineError::PdfRaster(format!(
            "Could not run `pdfinfo` (install poppler-utils): {e}"
        ))
    })?;

    if !output.status.success() {
        return Err(PipelineError::PdfRaster(format!(
            "pdfinfo failed: {}",
            String::from_utf8_lossy(&output.stderr)
        )));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut page_count: u32 = 0;
    let mut title: Option<String> = None;

    for line in stdout.lines() {
        if let Some(rest) = line.strip_prefix("Pages:") {
            page_count = rest.trim().parse().unwrap_or(0);
        } else if let Some(rest) = line.strip_prefix("Title:") {
            let t = rest.trim();
            if !t.is_empty() {
                title = Some(t.to_string());
            }
        }
    }

    if page_count == 0 {
        page_count = 1;
    }

    Ok(PdfMetadata {
        path: pdf_path.to_string_lossy().to_string(),
        file_name,
        page_count,
        file_size_bytes,
        title,
    })
}

/// Rasterize selected pages of a PDF into PNG/WebP images, invoking progress & image-ready callbacks
/// after every single page so the frontend can stream thumbnails immediately.
pub fn rasterize_pdf_streaming<FProg, FImg>(
    pdf_path: &Path,
    output_dir: &Path,
    page_range_expr: &str,
    opts: &ImageOptions,
    mut on_progress: FProg,
    mut on_image_ready: FImg,
) -> Result<Vec<PageImage>>
where
    FProg: FnMut(StageProgressEvent),
    FImg: FnMut(ImageReadyEvent),
{
    let meta = inspect_pdf(pdf_path)?;
    let pages = parse_page_range(page_range_expr, meta.page_count)?;
    let total = pages.len();

    std::fs::create_dir_all(output_dir)?;

    let mut results = Vec::with_capacity(total);
    let dpi_str = opts.dpi.clamp(72, 600).to_string();

    for (idx, &page_num) in pages.iter().enumerate() {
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
            message: format!("Rendering page {page_num} of {} ({} DPI)...", meta.page_count, opts.dpi),
        });

        let prefix = output_dir.join(format!("_raw_page_{page_num}"));
        let page_str = page_num.to_string();

        let status = Command::new("pdftoppm")
            .args([
                "-png",
                "-r",
                &dpi_str,
                "-f",
                &page_str,
                "-l",
                &page_str,
                "-singlefile",
            ])
            .arg(pdf_path)
            .arg(&prefix)
            .output()
            .map_err(|e| {
                PipelineError::PdfRaster(format!(
                    "Could not execute `pdftoppm` (install poppler-utils): {e}"
                ))
            })?;

        if !status.status.success() {
            return Err(PipelineError::PdfRaster(format!(
                "pdftoppm failed on page {page_num}: {}",
                String::from_utf8_lossy(&status.stderr)
            )));
        }

        let raw_png = prefix.with_extension("png");
        if !raw_png.is_file() {
            return Err(PipelineError::PdfRaster(format!(
                "Expected rendered file missing for page {page_num}"
            )));
        }

        let decoded = image::open(&raw_png)
            .map_err(|e| PipelineError::ImageProcess(format!("Failed decoding page {page_num}: {e}")))?;

        let final_name = format!("page_{:03}.{}", page_num, opts.format.extension());
        let final_path = output_dir.join(&final_name);

        let (width, height, size_bytes) = save_processed_image(&decoded, &final_path, opts)?;
        let _ = std::fs::remove_file(&raw_png);

        let thumbnail_data_url = encode_thumbnail_data_url(&decoded, 480)?;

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
