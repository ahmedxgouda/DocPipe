mod client;
mod note_builder;
mod push;

pub use client::AnkiConnectClient;
pub use note_builder::{build_note_fields, content_addressed_filename};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_filename_deterministically() {
        let name = content_addressed_filename("page_1.png", b"sample-bytes");
        assert!(name.starts_with("page_1-"));
        assert!(name.ends_with(".png"));
        assert_eq!(name.len(), "page_1-".len() + 12 + ".png".len());
    }
}
