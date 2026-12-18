use crate::types::{Result, UserPreferences};
use directories::ProjectDirs;
use std::path::PathBuf;

pub fn preferences_path() -> PathBuf {
    if let Some(dirs) = ProjectDirs::from("io", "docpipe", "DocPipe") {
        dirs.config_dir().join("preferences.json")
    } else {
        std::env::temp_dir().join("docpipe-preferences.json")
    }
}

pub fn load_preferences() -> UserPreferences {
    let path = preferences_path();
    if let Ok(content) = std::fs::read_to_string(&path) {
        if let Ok(prefs) = serde_json::from_str::<UserPreferences>(&content) {
            return prefs;
        }
    }
    UserPreferences::default()
}

pub fn save_preferences(prefs: &UserPreferences) -> Result<()> {
    let path = preferences_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(prefs)?;
    std::fs::write(&path, json)?;
    Ok(())
}
