mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::PipelineCancelState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            commands::cancel_pipeline,
            commands::check_anki_connection,
            commands::get_anki_metadata,
            commands::create_anki_deck,
            commands::read_text_file,
            commands::render_markdown_preview,
            commands::check_missing_markdown_images,
            commands::measure_markdown_layout,
            commands::export_markdown_to_pdf,
            commands::inspect_pdf_file,
            commands::rasterize_pdf_pages,
            commands::import_image_files,
            commands::transform_image,
            commands::push_cards_to_anki,
            commands::export_cards_to_apkg,
            commands::load_user_preferences,
            commands::save_user_preferences,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DocPipe Tauri application");
}
