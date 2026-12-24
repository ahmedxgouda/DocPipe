use crate::types::{AppReleaseInfo, PipelineError, Result};
use reqwest::header::{ACCEPT, USER_AGENT};
use serde::Deserialize;
use std::cmp::Ordering;
use std::time::Duration;

#[derive(Debug, Deserialize)]
struct GitHubReleasePayload {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    published_at: Option<String>,
    html_url: String,
}

#[derive(Debug, Deserialize)]
struct GitHubTagPayload {
    name: String,
}

/// Normalize a release tag (`v0.4.0`, `0.4.0`, `V1.2.3-beta.1`) by trimming whitespace and a leading `v`/`V`.
pub fn normalize_version_tag(tag: &str) -> &str {
    tag.trim()
        .strip_prefix('v')
        .or_else(|| tag.trim().strip_prefix('V'))
        .unwrap_or_else(|| tag.trim())
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedSemver {
    major: u64,
    minor: u64,
    patch: u64,
    prerelease: Option<String>,
}

fn parse_semver(raw: &str) -> Option<ParsedSemver> {
    let clean = normalize_version_tag(raw);
    let clean = clean.split('+').next().unwrap_or(clean);
    let (core, pre) = match clean.split_once('-') {
        Some((c, p)) => (c, Some(p.to_string())),
        None => (clean, None),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts
        .next()
        .map(|p| p.parse::<u64>())
        .transpose()
        .ok()?
        .unwrap_or(0);
    let patch = parts
        .next()
        .map(|p| p.parse::<u64>())
        .transpose()
        .ok()?
        .unwrap_or(0);
    Some(ParsedSemver {
        major,
        minor,
        patch,
        prerelease: pre,
    })
}

fn compare_prerelease(a: Option<&str>, b: Option<&str>) -> Ordering {
    match (a, b) {
        (None, None) => Ordering::Equal,
        (None, Some(_)) => Ordering::Greater,
        (Some(_), None) => Ordering::Less,
        (Some(pa), Some(pb)) => {
            let mut ia = pa.split('.');
            let mut ib = pb.split('.');
            loop {
                match (ia.next(), ib.next()) {
                    (None, None) => return Ordering::Equal,
                    (None, Some(_)) => return Ordering::Less,
                    (Some(_), None) => return Ordering::Greater,
                    (Some(sa), Some(sb)) => {
                        let ord = match (sa.parse::<u64>(), sb.parse::<u64>()) {
                            (Ok(na), Ok(nb)) => na.cmp(&nb),
                            (Ok(_), Err(_)) => Ordering::Less,
                            (Err(_), Ok(_)) => Ordering::Greater,
                            (Err(_), Err(_)) => sa.cmp(sb),
                        };
                        if ord != Ordering::Equal {
                            return ord;
                        }
                    }
                }
            }
        }
    }
}

fn compare_semver(a: &ParsedSemver, b: &ParsedSemver) -> Ordering {
    (a.major, a.minor, a.patch)
        .cmp(&(b.major, b.minor, b.patch))
        .then_with(|| compare_prerelease(a.prerelease.as_deref(), b.prerelease.as_deref()))
}

/// Returns `true` if `candidate` is strictly newer than `current` under SemVer rules.
pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    match (parse_semver(current), parse_semver(candidate)) {
        (Some(cur), Some(cand)) => compare_semver(&cand, &cur) == Ordering::Greater,
        _ => {
            let cur = normalize_version_tag(current);
            let cand = normalize_version_tag(candidate);
            !cand.is_empty() && cand != cur
        }
    }
}

/// Check GitHub Releases (falling back to GitHub Tags) for a newer released tag of `owner/repo`.
pub async fn check_github_latest_tag(
    owner: &str,
    repo: &str,
    current_version: &str,
) -> Result<AppReleaseInfo> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()?;
    let ua = format!("DocPipe/{}", normalize_version_tag(current_version));

    let latest_release_url =
        format!("https://api.github.com/repos/{owner}/{repo}/releases/latest");
    let resp = client
        .get(&latest_release_url)
        .header(USER_AGENT, &ua)
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await?;

    if resp.status().is_success() {
        let payload: GitHubReleasePayload = resp.json().await?;
        let latest_version = normalize_version_tag(&payload.tag_name).to_string();
        let has_update = is_newer_version(current_version, &latest_version);
        return Ok(AppReleaseInfo {
            current_version: normalize_version_tag(current_version).to_string(),
            latest_version,
            latest_tag: payload.tag_name,
            has_update,
            release_name: payload.name.filter(|s| !s.trim().is_empty()),
            release_notes: payload.body.filter(|s| !s.trim().is_empty()),
            published_at: payload.published_at,
            release_url: payload.html_url,
        });
    }

    // Fallback: inspect repository tags if no published GitHub Release exists yet
    let tags_url = format!("https://api.github.com/repos/{owner}/{repo}/tags?per_page=20");
    let tags_resp = client
        .get(&tags_url)
        .header(USER_AGENT, &ua)
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await?;

    if !tags_resp.status().is_success() {
        return Err(PipelineError::UpdateCheck(format!(
            "GitHub API returned HTTP {}",
            tags_resp.status()
        )));
    }

    let tags: Vec<GitHubTagPayload> = tags_resp.json().await?;
    let best_tag = tags
        .into_iter()
        .filter_map(|t| parse_semver(&t.name).map(|v| (v, t.name)))
        .max_by(|(va, _), (vb, _)| compare_semver(va, vb))
        .map(|(_, name)| name);

    let Some(latest_tag) = best_tag else {
        let cur = normalize_version_tag(current_version).to_string();
        return Ok(AppReleaseInfo {
            current_version: cur.clone(),
            latest_version: cur,
            latest_tag: current_version.to_string(),
            has_update: false,
            release_name: None,
            release_notes: None,
            published_at: None,
            release_url: format!("https://github.com/{owner}/{repo}/releases"),
        });
    };

    let latest_version = normalize_version_tag(&latest_tag).to_string();
    let has_update = is_newer_version(current_version, &latest_version);
    Ok(AppReleaseInfo {
        current_version: normalize_version_tag(current_version).to_string(),
        latest_version,
        release_url: format!("https://github.com/{owner}/{repo}/releases/tag/{latest_tag}"),
        latest_tag,
        has_update,
        release_name: None,
        release_notes: None,
        published_at: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_and_v_prefixed_tags_correctly() {
        assert!(is_newer_version("0.3.0", "0.3.1"));
        assert!(is_newer_version("0.3.0", "v0.4.0"));
        assert!(is_newer_version("0.3.0", "1.0.0"));
        assert!(is_newer_version("0.3.0-beta.1", "0.3.0"));
        assert!(is_newer_version("0.3.0-alpha.2", "0.3.0-alpha.10"));
        assert!(!is_newer_version("0.3.0", "0.3.0"));
        assert!(!is_newer_version("0.3.0", "v0.3.0"));
        assert!(!is_newer_version("0.3.0", "0.2.9"));
        assert!(!is_newer_version("0.3.0", "0.3.0-rc.1"));
    }
}
