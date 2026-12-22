mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::PipelineCancelState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            commands::cancel_state::cancel_pipeline,
            commands::anki::check_anki_connection,
            commands::anki::get_anki_metadata,
            commands::anki::create_anki_deck,
            commands::markdown::read_text_file,
            commands::markdown::render_markdown_preview,
            commands::markdown::check_missing_markdown_images,
            commands::markdown::measure_markdown_layout,
            commands::markdown::export_markdown_to_pdf,
            commands::pdf::inspect_pdf_file,
            commands::pdf::rasterize_pdf_pages,
            commands::images::import_image_files,
            commands::images::transform_image,
            commands::images::read_image_data_url,
            commands::anki::push_cards_to_anki,
            commands::anki::export_cards_to_apkg,
            commands::preferences::load_user_preferences,
            commands::preferences::save_user_preferences,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DocPipe Tauri application");
}
