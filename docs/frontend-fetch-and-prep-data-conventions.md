# Frontend: fetch & prepare data conventions

> Canonical reference for how the Vue frontend fetches data and prepares it for
> rendering. Read this before adding a page/pane/window that fetches data, or
> before changing how an existing one fetches.

## Two questions, kept separate

1. **How** to fetch-and-prepare a piece of data (and how to *replay* it, with the
   same or different parameters).
2. **When** to call it (lifecycle: on mount, on user request, on events, TTL, …).

This document specifies **#1 only**. The "when" policy is a separate concern and
is deliberately not fixed here; see the last section for where it will live.

## Operations (`repoActions`)

An **operation** is a replayable, parameterized callback on `repoActions` (the
app-wide action object built once at setup). Calling it again — with the same or
different arguments — is *replay*.

`repoActions` is the **only** home for these. A `useXxx` feature module runs once
at app setup and *registers* the callback; the `useXxx` module itself is never
re-invoked, only the callback it registered is.

Membership rule: `repoActions` holds only **capabilities that are reused across
components**. There are two flavors:

- **Shared-resource writers** — the result is written into a shared reactive
  store (`repoStatus.*`) so every reader sees it. Examples: `getStatus`,
  `updateHistory`/`ensureHistoryFresh`, `updateGitRepoExistence`,
  `gitignoreRead`. Components **read** the store reactively; they do not own the
  fetch, and the only replay entry is the callback. These are **not
  configurable** — one consumer must not reshape what others share.
- **Reusable per-invocation operations** — they write no shared state, but
  several components call them, so they are cross-component common. Examples:
  `executeGitCommand*`, `catFileBinary`/`catFileTextconv`, `textconv`, `diff`,
  `createModal`, `logError`. These may take per-call parameters (configurable),
  because they are per-invocation, not shared state.

Anything used by exactly **one** component (e.g. listing the worktree directory,
`git ls-tree` for one revision, `git diff --raw --stat` for one pair) is **not**
common → it stays the private concern of that component, as a local function. Its
replay is a local function, not a `repoActions` entry.

## Configurability

- **Shared state is never configurable.** A common value has one canonical
  source; a single consumer cannot adjust it per its needs.
- **Per-view output is configurable via operation parameters.** The canonical
  example is the file viewer: `catFileTextconv(resourceSpec, filename, params)`
  accepts `params.processor` to choose a textconv processor, supplied by the
  window/caller. Defaults reproduce current behavior, so nothing is forced to
  specify it.
- **Some operations are inherently fixed.** `catFileBinary` returns byte-accurate
  content for a resource spec and has nothing to configure.

## Naming

- File-content operations keep the **`catFile*`** family: `catFileBinary` (raw
  bytes), `catFileTextconv` (text + textconv headers). There is no separate
  "get file content" name — that is exactly what `catFile*` is.
- The download-to-browser step is **not** an operation: it is UI (how content is
  delivered), not part of the engine. It stays in the component/record as an
  `onDownload` callback.

## Component-local load state (`useLoadTask`)

`useLoadTask(run)` (in `src/frontend/app_js/src/common_vue_helpers/`) is the
uniform, minimal wrapper around one load operation. It owns **nothing** about how
`run` obtains data — `run` may be a single `fetch()`, a streamed `cat-file |
textconv` pipe, or `Promise.all([...]).then(prepare)`. It standardizes only the
component-facing lifecycle:

- `execute(...args)` → call `run(...args)`, store the result, track busy/error.
  The args are forwarded, so replaying with different parameters is a second
  `execute(...)` with different args.
- `reset()` → clear back to "not loaded yet".
- `{ data, error, isBusy, hasRun, notReady }` — reactive state. `hasRun` /
  `notReady` distinguish "not loaded yet" from "loaded, but the result is
  empty/falsy" (the pages previously used `!data`, which conflates the two).

The helper holds `data`; for operations that produce a derived result, the
composition happens *inside* `run`, not in the helper. Shared-resource readers
(status/history) do **not** use this helper — they read `repoStatus.*` and need
only a busy/error flag, which is a smaller pattern.

## File viewer

`window_fileviewer` is a presentational modal around the shared `catFileTextconv`
operation. It receives a `resourceSpec` (+ optional `params`) and fetches the
content itself through `useLoadTask`, so it is configurable (`params.processor`)
and can be re-fetched. The processor is chosen via the shared
`component-textconv-processor-select` control (default `auto`, plus the registered
types from `config.info.textconv_processors`); Replay re-runs the fetch, and after
a fetch the dropdown reflects the processor actually used (`headersRecognized.type`).
Once a real processor is reflected into the dropdown, the `auto` option is hidden
(it only remains as a fallback when the header value is not a recognized type).
Callers open it with `{ resourcepath, onDownload }` — they no longer pre-fetch and
shape the content. Download remains an `onDownload` callback (UI), built by the
caller.

The same `component-textconv-processor-select` control appears in each per-file
diff record of the revision-compare view (`page_version_compare/component_record.js`).
Each side reports its resolved `type` header; the record reflects that value back
into the dropdown once both content fetches resolve — a single blob side (added /
deleted / type-changed) contributes its own type, and two blob sides contribute it
only when they agree (otherwise the dropdown stays `auto`, which is also the correct
re-run mode). Replay re-fetches both sides and recomputes the diff.

## "When" to replay (out of scope here)

The trigger policy — on mount, on a Refresh button, on tab re-entry, on window
focus/visibility, on events (commit/init), TTL, deduplicating shared reads — is a
separate task that will build on these same `repoActions` callbacks. The
operations above guarantee replay is *possible*; nothing here decides *when* to
trigger it.
