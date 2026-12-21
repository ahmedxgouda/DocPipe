use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageFormat {
    Png,
    Webp,
}

impl Default for ImageFormat {
    fn default() -> Self {
        Self::Png
    }
}

impl ImageFormat {
    pub fn extension(&self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Webp => "webp",
        }
    }

    pub fn mime_type(&self) -> &'static str {
        match self {
            Self::Png => "image/png",
            Self::Webp => "image/webp",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageOptions {
    pub dpi: u32,
    pub format: ImageFormat,
    pub resize_enabled: bool,
    pub max_width: u32,
    pub compress_enabled: bool,
    pub quality: u8,
}

impl Default for ImageOptions {
    fn default() -> Self {
        Self {
            dpi: 200,
            format: ImageFormat::Png,
            resize_enabled: false,
            max_width: 1600,
            compress_enabled: false,
            quality: 85,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageImage {
    pub id: String,
    pub page_number: u32,
    pub name: String,
    pub path: String,
    pub thumbnail_data_url: String,
    pub width: u32,
    pub height: u32,
    pub size_bytes: u64,
    pub format: ImageFormat,
    pub dpi: Option<u32>,
    pub rotation: u16,
    pub cropped: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ImageTransformOp {
    Rotate90Cw,
    Rotate90Ccw,
    AutoCropMargins,
}
