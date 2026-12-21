use super::cancel_state::map_err;
use docpipe_core::preferences;
use docpipe_core::UserPreferences;

#[tauri::command]
pub async fn load_user_preferences() -> Result<UserPreferences, String> {
    tokio::task::spawn_blocking(move || Ok(preferences::load_preferences()))
        .await
        .map_err(map_err)?
}

#[tauri::command]
pub async fn save_user_preferences(prefs: UserPreferences) -> Result<(), String> {
    tokio::task::spawn_blocking(move || preferences::save_preferences(&prefs).map_err(map_err))
        .await
        .map_err(map_err)?
}
