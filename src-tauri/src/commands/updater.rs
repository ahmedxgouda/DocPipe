use docpipe_core::types::AppReleaseInfo;

const GITHUB_OWNER: &str = "ahmedxgouda";
const GITHUB_REPO: &str = "DocPipe";

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub async fn check_latest_release_tag() -> Result<AppReleaseInfo, String> {
    docpipe_core::updater::check_github_latest_tag(
        GITHUB_OWNER,
        GITHUB_REPO,
        env!("CARGO_PKG_VERSION"),
    )
    .await
    .map_err(|e| e.to_string())
}
