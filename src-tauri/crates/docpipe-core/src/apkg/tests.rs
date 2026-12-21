use super::*;
use image::{Rgba, RgbaImage};
use tempfile::tempdir;

#[test]
fn creates_valid_apkg_archive() {
    let dir = tempdir().unwrap();
    let img_path = dir.path().join("page_1.png");
    let img = RgbaImage::from_pixel(32, 32, Rgba([99, 102, 241, 255]));
    img.save(&img_path).unwrap();

    let cards = vec![CardSubmission {
        id: "1".to_string(),
        image_path: img_path.to_string_lossy().to_string(),
        image_name: "page_1.png".to_string(),
        front_text: "Question 1".to_string(),
        back_text: "Answer 1".to_string(),
        extra_text: None,
    }];

    let out = dir.path().join("deck.apkg");
    let summary = export_apkg_package(&cards, &AnkiOptions::default(), &out).unwrap();
    assert_eq!(summary.card_count, 1);
    assert!(out.is_file());
    assert!(summary.size_bytes > 500);
}

#[test]
fn cancels_apkg_export_and_cleans_up_partial_files() {
    let dir = tempdir().unwrap();
    let img_path = dir.path().join("page_1.png");
    let img = RgbaImage::from_pixel(16, 16, Rgba([99, 102, 241, 255]));
    img.save(&img_path).unwrap();

    let cards = vec![
        CardSubmission {
            id: "1".to_string(),
            image_path: img_path.to_string_lossy().to_string(),
            image_name: "page_1.png".to_string(),
            front_text: "Q1".to_string(),
            back_text: "A1".to_string(),
            extra_text: None,
        },
        CardSubmission {
            id: "2".to_string(),
            image_path: img_path.to_string_lossy().to_string(),
            image_name: "page_2.png".to_string(),
            front_text: "Q2".to_string(),
            back_text: "A2".to_string(),
            extra_text: None,
        },
    ];

    let out = dir.path().join("cancelled.apkg");
    let cancel = CancelToken::new();
    let cancel_on_progress = cancel.clone();
    let res = export_apkg_package_with_cancel(
        &cards,
        &AnkiOptions::default(),
        &out,
        &cancel,
        move |_ev| cancel_on_progress.cancel(),
    );
    assert!(matches!(res, Err(PipelineError::Cancelled)));
    assert!(
        !out.exists(),
        "partial .apkg file should not exist after cancel"
    );
    assert!(
        !out.with_extension("collection.anki2.tmp").exists(),
        "temporary sqlite file should be cleaned up after cancel"
    );
}
