use crate::types::{ImageFormat, ImageOptions, ImageTransformOp, PageImage, PipelineError, Result};
use base64::Engine;
use image::imageops::FilterType;
use image::{DynamicImage, GenericImageView, ImageFormat as ImgFmt, Rgba};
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

/// Automatically trim uniform light or dark margins around a scanned/rendered page.
pub fn auto_crop_margins(img: &DynamicImage) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 16 || h < 16 {
        return img.clone();
    }

    // Sample corner pixel as background reference (works for both light and dark PDF themes!)
    let bg = *rgba.get_pixel(0, 0);
    let tolerance: i16 = 18;

    let is_bg = |p: &Rgba<u8>| -> bool {
        if p[3] < 16 {
            return true;
        }
        (p[0] as i16 - bg[0] as i16).abs() <= tolerance
            && (p[1] as i16 - bg[1] as i16).abs() <= tolerance
            && (p[2] as i16 - bg[2] as i16).abs() <= tolerance
    };

    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0u32;
    let mut max_y = 0u32;

    for y in 0..h {
        for x in 0..w {
            if !is_bg(rgba.get_pixel(x, y)) {
                if x < min_x {
                    min_x = x;
                }
                if y < min_y {
                    min_y = y;
                }
                if x > max_x {
                    max_x = x;
                }
                if y > max_y {
                    max_y = y;
                }
            }
        }
    }

    // If page is blank or nearly full, leave unchanged
    if min_x >= max_x || min_y >= max_y {
        return img.clone();
    }

    // Add a tasteful 16px breathing pad around detected content
    let pad = 16u32;
    let cx = min_x.saturating_sub(pad);
    let cy = min_y.saturating_sub(pad);
    let cw = (max_x + pad + 1).min(w).saturating_sub(cx).max(1);
    let ch = (max_y + pad + 1).min(h).saturating_sub(cy).max(1);

    img.crop_imm(cx, cy, cw, ch)
}

/// Apply an in-place image transform (rotate 90° CW/CCW or auto-crop margins) and return refreshed metadata.
pub fn transform_image_file(path: &Path, op: ImageTransformOp) -> Result<PageImage> {
    let img = image::open(path).map_err(|e| PipelineError::ImageProcess(e.to_string()))?;

    let (transformed, rot_delta, cropped) = match op {
        ImageTransformOp::Rotate90Cw => (img.rotate90(), 90u16, false),
        ImageTransformOp::Rotate90Ccw => (img.rotate270(), 270u16, false),
        ImageTransformOp::AutoCropMargins => (auto_crop_margins(&img), 0u16, true),
    };

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let (fmt, img_fmt) = if ext == "webp" {
        (ImageFormat::Webp, ImgFmt::WebP)
    } else {
        (ImageFormat::Png, ImgFmt::Png)
    };

    transformed
        .save_with_format(path, img_fmt)
        .map_err(|e| PipelineError::ImageProcess(e.to_string()))?;

    let size_bytes = std::fs::metadata(path)?.len();
    let (width, height) = transformed.dimensions();
    let thumbnail_data_url = encode_thumbnail_data_url(&transformed, DEFAULT_THUMBNAIL_MAX_DIM)?;
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image.png")
        .to_string();

    Ok(PageImage {
        id: Uuid::new_v4().to_string(),
        page_number: 1,
        name,
        path: path.to_string_lossy().to_string(),
        thumbnail_data_url,
        width,
        height,
        size_bytes,
        format: fmt,
        dpi: None,
        rotation: rot_delta,
        cropped,
    })
}

/// Import an existing image file from disk, optionally normalizing/converting into the working directory.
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

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    #[test]
    fn auto_crop_trims_white_margins() {
        let mut img = RgbaImage::from_pixel(200, 200, Rgba([255, 255, 255, 255]));
        for y in 60..140 {
            for x in 50..150 {
                img.put_pixel(x, y, Rgba([20, 20, 20, 255]));
            }
        }
        let cropped = auto_crop_margins(&DynamicImage::ImageRgba8(img));
        assert!(cropped.width() < 150);
        assert!(cropped.height() < 130);
    }
}
