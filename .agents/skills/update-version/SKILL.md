---
name: update-version
description: >-
  Use this skill whenever bumping or releasing a new DocPipe app version
  (e.g., "update version to X.Y.Z", "bump version", "prepare release X.Y.Z").
  Ensures all four version manifests, frontend fallback version strings,
  and Cargo.lock stay synchronized and verified before tagging a release.
---

# DocPipe Version Update Skill

Follow this checklist whenever bumping DocPipe to a new SemVer version `X.Y.Z`
(do **not** include a leading `v` in manifests or git tags; DocPipe uses bare
SemVer tags such as `0.3.0`, `0.4.0`, `0.4.1`).

## 1. Validate the Target Version

- Confirm the target version is valid SemVer (`X.Y.Z` or `X.Y.Z-prerelease.N`).
- Check the current version in `package.json` to ensure the bump moves forward
  as intended.

## 2. Update All Version Manifests Together

Update the version string in all **four** manifests in one pass:

1. `package.json` — top-level `"version": "X.Y.Z"`
2. `src-tauri/tauri.conf.json` — top-level `"version": "X.Y.Z"`
3. `src-tauri/Cargo.toml` — `[package] version = "X.Y.Z"`
4. `src-tauri/crates/docpipe-core/Cargo.toml` — `[package] version = "X.Y.Z"`

## 3. Update Frontend Fallback Version Strings

Update the browser-preview / IPC fallback version strings so non-Tauri preview
mode matches the native binary version:

1. `src/hooks/useAppUpdater.ts` — `INITIAL_STATE.currentVersion`
2. `src/lib/tauri-api.ts` — `getAppVersion()` fallback return values

Search for any stray occurrences of the previous version (`OLD_VERSION`):

```bash
grep -rn 'OLD_VERSION' package.json src/ src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/crates/docpipe-core/Cargo.toml
```

Expected: zero remaining occurrences of `OLD_VERSION` in those files.

## 4. Refresh `src-tauri/Cargo.lock` & Verify Builds

Run TypeScript and Rust checks sequentially (avoid parallel Cargo invocations
sharing `src-tauri/target`):

```bash
cargo check --offline --manifest-path src-tauri/Cargo.toml
pnpm build
```

*(If another process such as `tauri dev` or `rust-analyzer` holds a lock on
`src-tauri/target`, pass `--target-dir /tmp/docpipe-target` and remove
`/tmp/docpipe-target` afterward — `src-tauri/Cargo.lock` is still refreshed in
place.)*

Confirm both workspace crates were updated in `src-tauri/Cargo.lock`:

```bash
grep -A 2 'name = "docpipe' src-tauri/Cargo.lock
```

Expected: both `docpipe` and `docpipe-core` show `version = "X.Y.Z"`.

## 5. Release Notes & Publishing Checklist (When Releasing)

Only run git commit/tag/push commands if the user explicitly asks you to:

1. Ensure `README.md` and `AGENTS.md` reflect any new user-facing features or
   architecture changes included in the release.
2. Commit the synchronized version bump.
3. Tag the commit with `X.Y.Z` (e.g. `git tag 0.4.1`) and push the tag.
4. Publish a GitHub Release for tag `X.Y.Z` to trigger
   `.github/workflows/release.yml` — building macOS (Apple Silicon & Intel),
   Linux, and Windows installers and, when `TAURI_SIGNING_PRIVATE_KEY` is
   configured in GitHub Secrets, attaching signed updater bundles and
   `latest.json`.
