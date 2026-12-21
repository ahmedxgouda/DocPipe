use super::encode::{encode_thumbnail_data_url, DEFAULT_THUMBNAIL_MAX_DIM};
use crate::types::{ImageFormat, ImageTransformOp, PageImage, PipelineError, Result};
use image::{DynamicImage, GenericImageView, ImageFormat as ImgFmt, Rgba};
use std::path::Path;
use uuid::Uuid;

/// Automatically trim uniform light or dark margins around a scanned/rendered page.
pub fn auto_crop_margins(img: &DynamicImage) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w < 16 || h < 16 {
        return img.clone();
    }

    // Sample corner pixel as background reference (works for both light and dark PDF themes)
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

    if min_x >= max_x || min_y >= max_y {
        return img.clone();
    }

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
