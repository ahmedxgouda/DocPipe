mod encode;
mod transform;

pub use encode::{
    encode_image_file_preview_data_url, encode_thumbnail_data_url, load_page_image_from_file,
    save_processed_image, DEFAULT_THUMBNAIL_MAX_DIM,
};
pub use transform::{auto_crop_margins, transform_image_file};

#[cfg(test)]
mod tests {
    use super::*;
    use image::{DynamicImage, Rgba, RgbaImage};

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
