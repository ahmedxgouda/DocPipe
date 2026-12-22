use crate::types::{ImageFormat, ImageOptions, PageImage, PipelineError, Result};
use base64::Engine;
use image::imageops::FilterType;
use image::{DynamicImage, GenericImageView, ImageFormat as ImgFmt};
use std::io::Cursor;
use std::path::Path;
use uuid::Uuid;

/// Default maximum dimension (in pixels) for high-DPI grid & fallback thumbnails.
pub const DEFAULT_THUMBNAIL_MAX_DIM: u32 = 960;

/// Generate a crisp PNG data URL thumbnail for grid previews and fallback rendering in the UI.
pub fn encode_thumbnail_data_url(img: &DynamicImage, max_dim: u32) -> Result<String> {
    let thumb = if img.width() > max_dim || img.height() > max_dim {
        img.resize(max_dim, max_dim, FilterType::Lanczos3)
    } else {
        img.clone()
    };

    let mut buf = Cursor::new(Vec::new());
    thumb
        .write_to(&mut buf, ImgFmt::Png)
        .map_err(|e| PipelineError::ImageProcess(e.to_string()))?;

    let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
    Ok(format!("data:image/png;base64,{b64}"))
}

/// Read an image file from disk (PNG, JPG, WebP, GIF, or SVG) into a preview-friendly `data:` URI.
pub fn encode_image_file_preview_data_url(path: &Path, max_dim: u32) -> Result<String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if ext == "svg" {
        let bytes = std::fs::read(path)?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
        return Ok(format!("data:image/svg+xml;base64,{b64}"));
    }
    let img = image::open(path).map_err(|e| PipelineError::ImageProcess(e.to_string()))?;
    encode_thumbnail_data_url(&img, max_dim)
}

/// Encode and write a `DynamicImage` using the requested format and optional resize.
pub fn save_processed_image(
    img: &DynamicImage,
    out_path: &Path,
    opts: &ImageOptions,
) -> Result<(u32, u32, u64)> {
    let mut working = img.clone();
    if opts.resize_enabled && opts.max_width > 0 && working.width() > opts.max_width {
        let new_h = ((working.height() as f64) * (opts.max_width as f64 / working.width() as f64))
            .round()
            .max(1.0) as u32;
        working = working.resize(opts.max_width, new_h, FilterType::Lanczos3);
    }

    if let Some(parent) = out_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let fmt = match opts.format {
        ImageFormat::Png => ImgFmt::Png,
        ImageFormat::Webp => ImgFmt::WebP,
    };

    working
        .save_with_format(out_path, fmt)
        .map_err(|e| PipelineError::ImageProcess(e.to_string()))?;

    let size_bytes = std::fs::metadata(out_path)?.len();
    Ok((working.width(), working.height(), size_bytes))
}

/// Import an existing image file from disk and build its `PageImage` metadata and thumbnail.
pub fn load_page_image_from_file(
    path: &Path,
    page_number: u32,
    dpi: Option<u32>,
) -> Result<PageImage> {
    let img = image::open(path).map_err(|e| PipelineError::ImageProcess(e.to_string()))?;
    let (width, height) = img.dimensions();
    let size_bytes = std::fs::metadata(path)?.len();
    let thumbnail_data_url = encode_thumbnail_data_url(&img, DEFAULT_THUMBNAIL_MAX_DIM)?;

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let format = if ext == "webp" {
        ImageFormat::Webp
    } else {
        ImageFormat::Png
    };

    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image.png")
        .to_string();

    Ok(PageImage {
        id: Uuid::new_v4().to_string(),
        page_number,
        name,
        path: path.to_string_lossy().to_string(),
        thumbnail_data_url,
        width,
        height,
        size_bytes,
        format,
        dpi,
        rotation: 0,
        cropped: false,
    })
}
