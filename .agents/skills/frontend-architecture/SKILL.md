---
name: frontend-architecture
description: >-
  Use this skill when creating, refactoring, or splitting React components,
  hooks, contexts, types, interfaces, or constants in the DocPipe frontend
  (`src/`). Enforces DocPipe's modular architecture: small single-responsibility
  identity and per-view components, focused domain hooks, one-type-per-file in
  `src/types/`, dedicated per-interface files in `src/interfaces/`, and
  separated runtime constants in `src/constants/`.
---

# DocPipe Frontend Architecture Skill

Follow these structural rules whenever adding new UI features or refactoring
existing frontend modules under `src/`.

## Directory Responsibilities

```text
src/
├── App.tsx                       # Thin root composition only
├── constants/                    # Runtime constants & defaults (no type/interface defs)
├── context/                      # Context providers composing domain hooks
├── hooks/                        # Reusable stateful domain hooks
├── interfaces/                   # Strictly `interface` declarations (1 per file)
│   ├── index.ts                  # Barrel re-exporting all interfaces
│   ├── <domain-model>.ts         # Shared domain / IPC / state interfaces
│   ├── hooks/                    # Hook deps & options interfaces
│   └── props/                    # Component props interfaces
├── types/                        # Strictly `type` aliases (1 per file)
│   ├── index.ts                  # Barrel re-exporting all types
│   └── <type-name>.ts            # Union / literal / alias types
├── lib/                          # Pure helpers, IPC wrappers, i18n, preview builders
└── components/
    ├── workbench/                # Identity layout & dialog wrappers wired to context
    ├── canvas/                   # Dedicated per-view & sub-UI canvas components
    ├── ui/                       # Radix/Tailwind UI primitives
    └── *.tsx                     # Top-level presentational panels
```

## Design Rules

### 1. One `type` per file in `src/types/`
- Place every `type` alias (unions, literal sets, narrow aliases) in its own
  kebab-case file: `src/types/<kebab-name>.ts`.
- Never declare `interface` or runtime `const` values inside `src/types/`.
- Re-export the type in `src/types/index.ts` (`export type { ... } from "./..."`).

### 2. One `interface` per file in `src/interfaces/`
- Place every `interface` in its own kebab-case file under `src/interfaces/`:
  - Domain / IPC / context interfaces: `src/interfaces/<kebab-name>.ts`
  - Component props interfaces: `src/interfaces/props/<component-kebab>-props.ts`
  - Hook parameter / dependency interfaces: `src/interfaces/hooks/<hook-kebab>-deps.ts` (or `-options.ts`)
- Never leave inline `interface` declarations inside `.tsx` components, `.ts`
  hooks, or `src/types/`.
- Re-export every interface in `src/interfaces/index.ts`.
- When a UI primitive props interface depends on `cva` variants (e.g.,
  `ButtonProps`, `BadgeProps`), import the variant symbol with `import type` to
  avoid runtime circular dependencies and re-export the props type from the
  primitive if needed.

### 3. Separate Runtime Constants (`src/constants/`)
- Keep runtime arrays, lookup maps, theme catalogs, and default objects in
  `src/constants/` (for example, `src/constants/pipeline.ts`).
- Import their shapes from `@/types/*` and `@/interfaces/*`.

### 4. Identity Components & Per-View Splitting
- Keep `src/App.tsx` declarative and thin: mount providers and compose named
  identity components (`WorkbenchShell`, `WorkbenchHeader`, `WorkbenchSidebar`,
  `WorkbenchCanvas`, `WorkbenchCardQueue`, `WorkbenchFooter`,
  `WorkbenchDialogs`).
- Whenever a component renders multiple distinct views, modes, toolbars, cards,
  overlays, or modals (e.g., `CenterCanvas.tsx`), extract each view and reusable
  UI unit into its own component under a feature subfolder (e.g.,
  `src/components/canvas/`):
  - Empty view -> `CanvasEmptyView.tsx`
  - Split editor/preview view -> `MarkdownSplitView.tsx`
  - Grid view -> `PagesGridView.tsx` + `CanvasPageCard.tsx` + `CanvasGridActionBar.tsx`
  - Overlays & modals -> `CanvasToolbar.tsx`, `CanvasDropOverlay.tsx`, `CanvasLightboxDialog.tsx`
- Keep each component focused on a single visual or behavioral identity.

### 5. Domain Hooks & Context Composition
- Extract cohesive stateful workflows (preferences, polling, execution/cancellation,
  layout measurement, item manipulation, file ingestion, keyboard shortcuts)
  into dedicated hooks in `src/hooks/`.
- Compose cross-cutting state inside `src/context/PipelineContext.tsx` and
  expose typed access via `usePipeline()`.
- Keep pure transformation utilities (e.g., `pageImageToCanvasItem`, local
  canvas transforms) in `src/lib/`.

### 6. Rust Serde Alignment
- For any interface or type mirroring `src-tauri/crates/docpipe-core/src/types.rs`,
  keep field names strictly aligned with `#[serde(rename_all = "camelCase")]`.

## Verification Checklist

After creating or refactoring frontend modules, run these checks before finishing:

1. **Confirm no stray `interface` declarations exist outside `src/interfaces/`:**
   ```bash
   grep -rn "^export interface \|^interface " src/ --exclude-dir=interfaces
   ```
   Expected: no output.

2. **Confirm no `interface` declarations exist in `src/types/` and no `type` aliases exist in `src/interfaces/`:**
   ```bash
   grep -rn "interface " src/types/
   grep -rn "^export type .*=" src/interfaces/
   ```
   Expected: no output.

3. **Run strict TypeScript check and production bundle:**
   ```bash
   pnpm build
   ```
   Expected: `tsc --noEmit` and `vite build` both exit with code `0` (strict
   mode, `noUnusedLocals`, and `noUnusedParameters`).
