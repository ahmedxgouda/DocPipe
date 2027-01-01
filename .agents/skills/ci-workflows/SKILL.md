---
name: ci-workflows
description: >-
  Use this skill when creating, modifying, or refactoring GitHub Actions
  workflows (`.github/workflows/`) or reusable composite actions
  (`.github/actions/`) in DocPipe. Enforces DRY composite actions for repeated
  steps, reusable `workflow_call` workflows for multi-job orchestration, 40-char
  SHA pinning with version comments for Dependabot, minimal permissions, merge
  queue compatibility, and cross-platform shell safety.
---

# DocPipe CI Workflows & Composite Actions Skill

Follow these design rules whenever adding or refactoring GitHub Actions
workflows or composite actions under `.github/`.

## Directory Layout

```text
.github/
├── dependabot.yml               # Daily npm, Cargo, and github-actions updates
├── actions/                     # Local composite actions (shared step sequences)
│   ├── setup-node/
│   │   └── action.yml           # pnpm + Node.js + pnpm cache + frozen install
│   └── setup-rust/
│       └── action.yml           # Linux Tauri apt deps + rust-toolchain + rust-cache + dist/
└── workflows/                   # Top-level and reusable workflows
    ├── checks.yml               # Reusable Checks workflow (workflow_call + workflow_dispatch)
    ├── tests.yml                # Main CI pipeline (push/PR/merge_group): checks -> JS & Rust tests
    └── release.yml              # Multi-platform Tauri v2 release builds on GitHub Release
```

## Choosing the Right Reuse Primitive

| Need | Use | Example |
| --- | --- | --- |
| Same sequence of **steps** repeated across 2+ jobs or workflows (toolchain setup, OS packages, caching, installs) | **Composite Action** (`.github/actions/<name>/action.yml`) | `setup-node`, `setup-rust` |
| Multi-**job** stage (checks, test suite, deploy gate) that other workflows must invoke or depend on via `needs:` | **Reusable Workflow** (`.github/workflows/<name>.yml` with `on: workflow_call`) | `checks.yml` called by `tests.yml` |

Never copy-paste multi-step setup blocks across jobs or workflows — extract a
composite action under `.github/actions/<kebab-name>/action.yml` instead.

## Design Rules

### 1. Composite Action Standards (`.github/actions/<name>/action.yml`)
- **Single responsibility:** One clear purpose per action (e.g., `setup-node`,
  `setup-rust`). Keep inputs focused, documented with `description`, and given
  sensible defaults so common callers need zero or minimal `with:` overrides.
- **Explicit `shell: bash` on every `run:` step:** GitHub Actions requires a
  `shell` field on every `run` step inside a composite action, and `bash` works
  consistently across Ubuntu, macOS, and Windows runners.
- **Guard OS-specific steps with `runner.os`:** Never assume Linux in shared
  actions — gate `apt-get` steps with `if: runner.os == 'Linux' && ...` so the
  same action works on `ubuntu-22.04`, `macos-latest`, and `windows-latest`.
- **Checkout before local actions:** Every job calling `./.github/actions/...`
  must run `actions/checkout` first.
- **Boolean inputs as strings:** Composite action inputs are always strings;
  declare defaults as `"true"` / `"false"` and compare with
  `inputs.<name> == 'true'`.

### 2. Reusable Workflow Composition (`workflow_call`)
- **Gate downstream test/release jobs via `workflow_call` + `needs:`**, never
  `workflow_run`:
  - `workflow_run` does not satisfy `merge_group` required status checks and
    does not attach checks cleanly to pull requests.
  - Calling `uses: ./.github/workflows/checks.yml` inside `tests.yml` and
    declaring `needs: checks` on test jobs runs checks once per commit and
    reports every check (`Checks / JS Checks`, `Checks / Rust Checks`,
    `JS Tests`, `Rust Tests`) natively on `pull_request`, `push`, and
    `merge_group`.
- Keep reusable workflows independently runnable on demand by pairing
  `workflow_call:` with `workflow_dispatch:` (and do **not** duplicate
  `push`/`pull_request`/`merge_group` triggers on the callee if the caller
  already runs on those events).

### 3. Triggers, Concurrency & Merge Queue
- Standard CI triggers:
  ```yaml
  on:
    push:
      branches: [main]
    pull_request:
    merge_group:
    workflow_dispatch:
  ```
  Filtering `push` to `[main]` avoids running CI twice on every PR / Dependabot
  branch while still testing direct pushes and merges to `main`.
- Configure `concurrency` on PRs without cancelling `main` or `merge_group`:
  ```yaml
  concurrency:
    group: ${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.event.pull_request.number || github.ref }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```

### 4. Security & Supply-Chain Hygiene
- **Pin every external `uses:` action to a full 40-character commit SHA** with a
  trailing version comment (`# vX.Y.Z` or `# stable`) in both
  `.github/workflows/` and `.github/actions/` so Dependabot's `github-actions`
  ecosystem updates them automatically.
- **Declare explicit least-privilege `permissions:`** at the top of every
  workflow (`contents: read` for CI; `contents: write` only where publishing
  releases).
- **Never interpolate untrusted expressions directly in `run:` scripts** (such
  as PR titles, branch names, or commit messages); pass dynamic values through
  `env:` variables instead.

### 5. DocPipe / Tauri CI Specifics
- **Keep Node & pnpm versions aligned:** Node is configured in
  `.github/actions/setup-node/action.yml` (currently Node `22`), while pnpm is
  pinned in `package.json`'s `packageManager` field (currently `pnpm@10.33.3`)
  so local Corepack, Dependabot, and `pnpm/action-setup` all resolve the exact
  same version without duplicate `version:` inputs. Keep pnpm dependency
  `overrides` in `pnpm-workspace.yaml` rather than `package.json`.
- **Ensure `dist/` exists for Rust-only jobs:** `src-tauri/build.rs` validates
  `frontendDist` (`../dist`) at compile time; keep `ensure-dist: "true"` (default)
  for Rust checks/tests and pass `ensure-dist: "false"` in `release.yml` where
  `tauri-action` builds `dist/` via `pnpm build`.
- **Rust cache scope:** Point `swatinem/rust-cache` at `./src-tauri -> target`.

## Verification Checklist

After creating or modifying workflows or composite actions:

1. **Verify every external action is pinned to a 40-character SHA:**
   ```bash
   grep -rn "uses:" .github/workflows/ .github/actions/ | grep -v "uses: \./" | grep -vE "@[0-9a-f]{40}"
   ```
   Expected: no output.

2. **Verify every `run:` inside `.github/actions/` has a `shell:`:**
   Inspect all `.github/actions/*/action.yml` files to ensure each `run:` step
   declares `shell: bash`.

3. **Validate YAML syntax & Prettier formatting:**
   ```bash
   pnpm format:check
   ```
   Expected: all `.github/workflows/*.yml` and `.github/actions/*/action.yml`
   files pass with exit code `0`.
