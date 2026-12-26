# Project context

> Living document. Updated after every task. Read this first at the start of every task.

## What this is

`gitgui` is a self-contained git GUI: a Python backend (self-written webserver,
no Flask/Django) plus a Vue frontend written as plain `.js`/`.css` (no
`.vue`/`.ts`). The distributable is a single `dist/gitgui_bundle.py`, produced
by `build.sh` via the `pinliner` submodule; runtime assets are embedded as
`GENERATED/` Python modules (no standalone JS/CSS/.env at runtime).

## Build & test

- `build.sh` is the single build entry point; it works after a fresh clone
  and does not require Node.
- Node/Vite/Vitest may be used only to speed up frontend development/tests.
- Development tests live in `tests/` (not bundled). `tests-real-sensitive-data/`
  is gitignored and must never be committed.

## Build scripts & dependency split

- `build.sh` installs only **dev/build** deps from `requirements-dev.txt`
  (`rjsmin`, `csscompressor`, `python-dotenv`, `pytest`, `pytest-html`), not the
  full `requirements.txt`.
- `requirements.txt` is now **runtime-only** (`beautifulsoup4`, `python-dotenv`,
  `PyYAML`, `markdown-it-py`, `rich`, `pywebview`); it is shipped to `dist/` and
  installed by `run.sh` into the live program's own venv.
- `src/textconv/processors/*/requirements.txt` are runtime deps: `build.sh` no
  longer installs them; it embeds them inline into the generated `dist` run
  scripts (`run.sh`, `run_init.sh`, `run_init.bat`) instead of shipping a
  separate `optional_dependencies/` folder. `build.sh` also brings the two new
  `run_init.sh` / `run_init.bat` scripts to `dist/`: they only create the venv
  and install `requirements.txt` + the optional deps (no program launch).
- Removed dead code from `build_templates.py`: the `BeautifulSoup` import,
  `sanitize_classname`, `wrap_div`, `build_py_dist` (and its `renderers` entry).
  `sanitize` and `build_html_template` are still used (generate `TEMPLATE.py`).
- Same split in the `webinput` submodule: `requirements.txt` = `beautifulsoup4`
  (runtime); new `requirements-dev.txt` = `pytest`, `pytest-html`.
- `build.sh` also generates `src/GENERATED/SOFTWARE_LICENSES.py` from
  `components-licenses.json` (via the new `bundle-json-into-py` helper, which
  writes the parsed JSON as a native `dict`) and now names the HELP variable
  `_HELP_MSG` instead of `_MD`.

## Frontend: two ways to run

The Vue app (`src/frontend/app_js`) is served in two ways; **both must keep
working**, and both should be exercised during development when their
requirements are met.

### 1. Vite dev server (development only)

- Launched from `src/frontend/app_js` with npm: `npm install`, then
  `npm run dev`.
- Requires **Node** (see `engines` in `package.json`) **and** the Python backend
  running, because Vite serves only the frontend and proxies every API call to
  the backend.
- `vue` and `vue-router` resolve from `node_modules` (the `vue` alias in
  `vite.config.js`); `vite.config.js` proxies `/command`, `/repo`, `/config`,
  `/health`, `/files`, `/browse`, `/textconv` and `/assets` to
  `http://localhost:5180` (the backend's default port, `PORT_START_WITH`).
- This is the fast hot-reload path (and the one that enables Vitest/lint); use
  it while iterating on UI code.

### 2. Backend-served bundle (the normal/final app)

- Only the **Python backend** runs (`python -m src.launcher --program gitgui
  --working-tree <path> --git-directory-location <path>`); no Node.
- The backend renders the page (`endpoints_html_paths/page_home.py render_page_home`); its
  `<head>` maps `vue` and `vue-router` to `/assets/vendorlibs/...` via an
  **importmap** and then loads `/assets/app.js` as an ES module.
- `build.sh` produces these assets **without Node**: `py_js_bundler`
  (`src/frontend/bundler_engine/lib/py_js_bundler`) bundles `app_js` into
  `src/frontend/GENERATED/app.js`, and `vue.js` / `vue-router.js` / fonts are
  packaged into `src/frontend/GENERATED/ASSETS.py`, served at runtime by the
  `/assets/*` endpoint.

### Requirements & the both-must-work rule

- Both modes need the backend running; the backend needs the `GENERATED/`
  artifacts that `build.sh` produces (run it once after a fresh clone).
- Mode 1 additionally needs Node; mode 2 additionally needs a `build.sh` run
  whenever JS changes.
- Every JS change must work under **both** modes: JS that npm/Vite accepts must
  also pass `py_js_bundler`. When valid JS is accepted by npm but rejected by
  `py_js_bundler`, **update `py_js_bundler`** instead of bending the JS: for
  common, widespread, not-too-tricky syntax the bundler should follow standard
  JS rather than the JS being contorted to fit the still-incomplete bundler.
  Only fall back to a JS-side compromise when the construct is genuinely exotic
  and a bundler update would be disproportionately complicated.

## Releases

- Version tags are annotated and follow `vX.YYY.ZZZ` (e.g. `v0.018.000`).
- The tag message is a release note: first line is the version, then a summary
  of the changes since the previous tag, grouped by theme (Features / Streaming
  / Performance & observability / Fixes & housekeeping).
- Latest tag: `v0.022.000`.

## Submodules

- `src_dev_build/lib/pinliner` (bundling)
- `src/frontend/bundler_engine/lib/py_js_bundler` (self-written JS bundler)
- `src/webserver_engine/webserve` (self-written webserver)
- `src/lib/webinput` (its own `.clinerules/`, `docs/`, `build.sh`, `build_assets.py`; the outer `build.sh` runs its `build.sh` before pinliner)
- `src/frontend/app_js/src/lib/myers-diff` (diff library)

## Conventions

- `.clinerules/` holds the machine rules: architecture/imports, frontend/build,
  testing, code style & errors, JS, CSS, commit messages, GitHub issues in
  commits, dates & time, optional dependencies, the `common.css` changelog rule,
  and this project-context rule.
- Global CSS `src/frontend/endpoints_html_paths/template/templates/common.css` is a shared "skin";
  every change must be logged in the adjacent `common.css.changelog.md`.
- `docs/maintenance-log.md` holds cross-project structural notes (import style,
  bundling/call conventions) shared with sibling projects of the same shape;
  repo-specific notes stay in `docs/project-context.md`.
- `docs/dev-docs.md` is the stable developer reference ("what each part is, why,
  how the pieces fit"); imperative rules stay in `.clinerules/`, living scratch
  notes stay here in `docs/project-context.md`.
- Submodule test convention: make a submodule's `tests/` a package
  (`tests/__init__.py`) and use relative imports (`from ..src.… import …`).
  Absolute `src.*` imports resolve to the *parent* repo's `src` when run from the
  repo root, and identical test basenames collide (both imported as the same
  top-level module); relative imports always reach the submodule's own code.
- Provisional planning/scratch notes are gitignored via `.roadmap-*` (mirrors the
  sibling `apqa` project); the real roadmap is `docs/roadmap.md` (tracked).

## Component & license registry

- `components-licenses.json` (repo root) is the machine-readable registry of every component with
  an author that is bundled with or used by gitgui, maintained by hand (no
  generator yet). It is intended to drive an "About / software licenses" page.
- Format: a top-level `meta` object (field legend + notes), a `components`
  array, and a short `unbundled_dependencies` array. Each component records:
  `id`, `name`, `kind` (`self-authored | fork | vendored | build-tool`),
  `bundled`, `scope`, `version`, `authors[]` (`{name, role}`), `homepage`,
  `source`, `repository` (only for forks, = the fork URL), `license`,
  `license_spdx`, `license_local` (path in repo), `license_local_kind`
  (`full-text | header-only | none`), `license_remote`, `license_url`
  (app-served URL, e.g. `/component-licenses/{id}/LICENSE`), `note`.
- `components` holds 16 shipped/maintained entries (self-authored submodules +
  vendored frontend assets + the two forks). A separate short
  `unbundled_dependencies` array lists the 12 pip packages that are NOT in the
  bundle (requirements.txt = runtime, requirements-dev.txt = build/test,
  per-processor = optional): `name`, `scope`, `purpose`, `source`, `license`,
  `license_spdx` only — they ship their own license in their installed
  `.dist-info`, so no local copy is kept.
- Self-authored (author = Andrey Putilov / The-city-not-present): `gitgui`
  (the app itself), `webserve`, `webinput`, `questionnaire` (qre),
  `py_translatable_text_class`, `py_js_bundler`. All Apache-2.0.
- Forks: `pinliner` (Gorka Eguileor, Copyright Red Hat 2015; build tool, NOT
  bundled) and `myers-diff` (Jamie Peabody; bundled). Both Apache-2.0.
  `pinliner` credits now lead with Andrey Putilov
  (`maintainer of current version`), then Gorka Eguileor (`original author`),
  then Red Hat, Inc. (`original copyright holder`) — that fork survived real
  transformations (fixed for Python 3.12+ importlib loader). `myers-diff` keeps
  the upstream author first: its fork only reformatted the input shape / import
  style, with no substantial changes.
- Vendored third-party frontend: `vue` 3.5.41, `vue-router` 5.4.0, `marked`
  18.0.9, `dompurify` 3.4.11, `ibm-plex-sans`, `ibm-plex-mono`, `remix-icon`
  4.9.0, `normalize-css`.
- Vendored third-party frontend now ships **full license texts** for every
  library (MIT for `vue`/`vue-router`/`marked`/`normalize.css`; Apache-2.0 +
  MPL-2.0 for `dompurify`), stored next to each asset and recorded via
  `license_local`/`license_local_kind: full-text`. The earlier compliance gap
  (header-only or no text) is resolved.
- The JSON is bundled at build time into `src/GENERATED/SOFTWARE_LICENSES.py`:
  `build.sh` pipes `components-licenses.json` through
  `build_templates.py --program bundle-json-into-py --varname _SOFTWARE_LICENSES`,
  which parses the JSON and writes the native `dict` via `repr` (approach #2 — see
  that program's docstring for the alternative "embed the literal JSON string and
  parse it at runtime" approach). `main_gitgui_program.py` imports
  `_SOFTWARE_LICENSES` directly as `software_licenses` (a structured `dict`) and
  exposes it on the config object under `software_licenses`.
- The registry is rendered to HTML by `src/frontend/endpoints_html_paths/page_component_licenses.py`:
  `render_component_licenses_html()` builds a compact technical listing (h2
  "Components", h3 per entry, a `<dl>` of `gitgui-lic-*` field rows) from
  `config['software_licenses']`. The `unbundled_dependencies` array is not
  rendered (those pip packages aren't shipped with the app). It is served at
  the new `/about/component-licenses` route and appended to the `/about` page.
  Listing styles live in `src/frontend/project_specific.css` under
  `.gitgui-licenses` (compact heading sizes, small indents). The "License file"
  value links to the `license_url` field (now in `components-licenses.json`,
  `/component-licenses/{id}/LICENSE`) with `target="_blank"`.
- The license file *contents* are bundled separately at build time into
  `src/GENERATED/SOFTWARE_LICENSES_FILES.py` via
  `build_templates.py --program bundle-license-files-into-py --varname
  _SOFTWARE_LICENSES_FILES`. It defines `_SOFTWARE_LICENSES_FILES`, a list of
  `{path, url, get_payload}` where `get_payload` is a module-level function
  whose body holds the file text (via `repr`) — so the text is not materialized
  at import time. `main_gitgui_program.py` imports it best-effort (required in
  the bundle) and exposes `config['iface']['get_software_licenses']` (a getter,
  so the payloads are never serialized into `/config`). The new endpoint
  `/component-licenses/<id>/LICENSE`
  (`src/frontend/endpoints_component_licenses_path.py`) serves that text.
- `src/GENERATED/HELP.py`'s embedded variable was renamed `_MD` → `_HELP_MSG`
  (via `build.sh --varname`, plus the imports in `main_gitgui_program.py` and
  `main_print_help.py`).
- `docs/dev-docs.md` "Vendored libraries" section now spells out the policy:
  fewer dependencies / fewer vendored libs is better, but adding one is fine when
  reasoned; static-file assets are bundled via the `GENERATED/` technique (can't
  drop a raw file into a pinliner bundle); and every vendored asset must be
  tracked in `components-licenses.json` (`kind: "vendored"`). Also added a short
  note: the running app should make no network requests to the outside internet
  (no CDNs); remote operations are user-initiated only.

## Per-user app home directory

- The app stores per-user helper files (settings, last-opened project, future
  cached/derived data) in an OS-designated, app-namespaced directory resolved
  by `src/get_app_home_dir.py`: macOS `~/Library/Application Support/gitgui`,
  Windows `%APPDATA%\gitgui`, Linux `$XDG_CONFIG_HOME/gitgui` (fallback
  `~/.config/gitgui`).
- `get_app_home_dir()` returns a `Path`, does **not** create the directory
  (consumers `mkdir(parents=True, exist_ok=True)` lazily), and honors the
  `GITGUI_HOME_DIR` env override (used by tests).
- `main_gitgui_program.py` imports it and exposes the resolved location on the
  config object as `config['app_home_dir']` (stringified, like `working_tree`).
- This is user *data*, not app-shipped assets, so it does not violate the "no
  separate local files at runtime" rule (which covers `help.md`, `version.md`,
  `.env`, JS/CSS — those stay bundled as `GENERATED/` modules).

## webserve logging & events

- `src/webserver_engine/webserve` (submodule) takes a single `Webserver(config)`
  dict and **emits structured events** instead of printing to the console. Its
  built-in console logging is behind `config['logging']['to_stdout']` (default
  `True`); structured events are behind `config['logging']['to_event_queue']`
  (default `False` — if enabled they must be consumed, or memory grows).
- Events (via `Webserver.events.subscribe(listener(event_name, payload))`):
  `webserver_start`, `webserver_stop`, `request` (method/path/status_code/
  timestamp/remote_address/request_line/response_size), and `error`
  (message + traceback).
- The caller (`src/main_gitgui_program.py`) builds two purpose-scoped dicts:
  `webserve_config` (`script_name`, `http_host`, `http_port`, `is_threading`,
  `logging={'to_stdout': False, 'to_event_queue': True}`) and
  `webserve_logging_config` (`script_name`), passing each to `Webserver(...)` /
  `WebserveLogger(...)`. It subscribes `src/helper_webserve_logging.py`'s
  `WebserveLogger` to the events and exposes the capped (10k) JSON-safe log via
  `config['iface']['get_webserve_log_records']` (a getter, so the live list is
  never serialized as part of the config).
- `WebserveLogger` uses the stdlib `logging` module with two handlers — INFO →
  stdout (start/request/stop), WARNING+ → stderr (errors/notices) — and
  reproduces the old coloring.
- Handler contract: webserve calls each endpoint handler as
  `renderer(net_request_handler, event_data)`; gitgui binds the app config via
  `functools.partial(handler, app_data=config)`, so the endpoint table (and
  everything under `src/frontend`) is unchanged. webserve also has optional
  `config['security']` (request-line/header/body size limits) and
  `config['error']` (error-delivery switches) buckets; gitgui passes neither and
  relies on defaults. The submodule documents this in
  `src/webserver_engine/webserve/docs/maintenance-log.md`.

## Modals (frontend)

- Modal infrastructure lives in `src/frontend/app_js/src/common_components/modals/`
  and is exposed to components as `repoActions.createModal(ComponentOrVNode)` via
  `common_app_features/app_modals` (mounted once as `<modals>` in `app.js`).
- API: `const result = await repoActions.createModal(Comp)`. The modal component
  receives `resolve`/`reject` props; `resolve(value)` resolves the promise with
  `value`, `reject(reason)` rejects it. **Idiom:** rejecting with a non-Error
  value means "user cancelled" (dismiss button / "x"); rejecting with an `Error`
  means a real error. Callers `try/catch` the `await` and drop non-Error
  rejections; real errors bubble up to `repoActions.logError` at root call sites.
- The promise in `modals/_context.js` is the bridge between the global
  `createModal()` entry point and the mounted `<modals>` placeholder (two
  "parallel universes"). It resolves to the site's own `createModal` when the
  site mounts; calls before mount are simply deferred until then.
- Modal scrolling: `.mdm-git-ui-modal-wrapper` is `position: fixed; top: 56px`
  with `max-height: calc(100vh - 86px)` (dvh fallback); only
  `.mdm-git-ui-modal-inner` scrolls (`overflow-y: auto`). Small modals keep the
  page-behind-scroll behavior; tall modals scroll internally and never clip
  below the viewport.
- The bottom-of-modal **Close** button wears `mdm-btn mdm-modal-close` (standard
  button skin + modal-close role). `.mdm-modal-close` lives in
  `common_components/modals/styles.css` and sizes the button consistently while
  adding `--mdm-space-0-5x` (15px) breathing room above it. Every modal with a
  dedicated Close button (list-changed-files, show-message, file viewer,
  gitignore help, ajax-page-view) uses these two classes.

## Navigation & routing (vue-router)

- Uses **vue-router v4 + `createWebHashHistory`** (hash URLs `/#/...`), so the
  self-written backend needs no catch-all; refresh/deep-link/back all work.
- Top-level tabs are top-level child routes; per-tab pages are nested routes
  rendered in `<router-view>` (swap-on-navigate). The browser Back button is the
  back navigation.
- `repoStatus`/`repoActions` are module-level reactive singletons
  (`app/app_context.js`), passed to route components via vue-router's route
  `props` option.
- Page-local state is preserved across navigation with `<keep-alive>` (the
  `v-slot="{ Component }"` + `<component :is="Component">` form), so back-
  navigation restores the component instance instead of re-fetching. See "Known
  gotchas" for the form that does NOT work.
- Modals sync to browser history: on open `router.push({ query: { modal: … } })`,
  on resolve/reject `router.back()`; a browser Back rejects the top modal
  (non-Error = cancel) before navigating the page.

### vue-router vendoring

- vue-router is vendored as a **pre-bundled ESM file**, not the official
  `vue-router.esm-browser.js` (which imports `@vue/devtools-api`, a multi-file
  package an importmap can't point a single bare specifier at). Rolldown bundles
  it with `--external vue`, so `@vue/devtools-api` is inlined and only `vue`
  remains a bare import.
- Source: `src/frontend/assets_vendor_libs/vue_router/vue-router.browser.js`
  (+ README with the one-time rebuild command). Flow: `build_templates.py`
  `build_resource_vue_router()` → `vendorlibs/vue-router.js` → `build.sh` →
  `ASSETS.py` `vendorlibs_vue_router_js` → served at
  `/assets/vendorlibs/vue-router.js`.
- Importmap in `endpoints_html_paths/page_home.py render_page_home` maps
  `"vue-router": "./assets/vendorlibs/vue-router.js"`.
- **v5 everywhere:** `app_js/package.json` declares `"vue-router": "^5.4.0"` and
  the committed artifact `vue-router.browser.js` is re-vendored to **v5.4.0**.
  The rolldown rebuild inlines `@vue/devtools-api` **and `nostics`** (a new v5
  dependency) and keeps only `vue` external.
- Vendored `vue.esm-browser.js` is Vue **3.5.41**; `package.json` allows `^3.5.40`.

## Records filter component (frontend)

- `src/frontend/app_js/src/common_components/filter_records_form/` is the uniform
  filter + sort + paginate wrapper (`<component-filter-records-form>`) used by
  every record list. See its README for the full usage contract.
- Refactored to a **scoped slot** API: the component computes the processed list
  and exposes it as the slot prop `{ records }`. Consumers no longer need a
  template `ref` + a `computed` calling `paginateAndSort`.
- The leaf-side "apply my classes" requirement is a single helper,
  `recordsFilterClasses(componentRecordsFiltData)` (named export of the same
  module), spread into each record's root `:class` — replacing the inline
  `...(componentRecordsFiltData?.cssClasses||[])`.
- Gotcha: the helper must be **returned from `setup()`** (or registered globally);
  a Vue template cannot call a bare imported function. A missing return is a
  runtime *render* error, not a bundling error — the bundler only tokenizes JS
  and does not compile Vue templates.
- Two-layer filtering is intentional and preserved: never-shown records are
  dropped from the rendered array; previously-shown records are CSS-hidden
  (`display:none`) so re-showing is instant while typing. The keep-alive grace
  period is now a named constant `RECORDS_VISIBILITY_GRACE_MS` = 15000 ms
  (was a hardcoded 300000 / "5 minutes").
- Fixed latent bugs in the component: undefined `len`, `Exception`, and `logErr`
  (now `records.length`, `Error`, and `import logErr from '../_log_error_proxy'`).
- Added a regex-capable text filter input (`common_components/input_regex_text`,
  registered as `component-input-regextext`) that looks like the shared
  `.mdmreport-control` text box but shows a clickable `.*` toggle at the right
  that turns green (`--mdm-color-green`) when regex mode is on. It emits
  `{ text, regex }`; `filter_records_form/match/regex_text.js` interprets it
  (case-insensitive substring when off, `new RegExp(text)` when on; invalid
  regexes while typing match nothing). It is now the default input for text and
  unspecified/"uncertain type" columns, with regex mode **off** by default.
- The filter-field row is now a responsive CSS **grid** (was a flex-wrap row):
  `.mdm-ui-recordsfilter .mdm-ui-recordsfilter-form .mdmreport-controls-group`
  uses `grid-template-columns: 1fr` (mobile-first, one field per line) and, via
  `@container (min-width: 220px)`, `repeat(auto-fill, minmax(220px, 1fr))`. Each
  column `<label>` is a vertical flex stack, so every control — text, number,
  datetime — is the **same width** (the old mismatch: regex boxes were wider,
  date/number narrower). The group's shared negative side margins are
  neutralized (`margin: 0`) and the label's shared side padding is dropped
  (`padding: 0`) in favor of a grid `gap` (`var(--mdm-space-0-5x)`), so the
  first/last fields align with the banner's content edge (was 7.5px inset).
  Effectively a new column every ~220px of the row
  (~660/880/1100 container widths minus the banner's 28px padding), with 5
  columns (20% each) at a 1200px container. Removed the now-dead compact-view
  `flex: 0 0 33.31%` override in `page_files_local_list/style.css` (a no-op on
  grid items). The layout resolves against the nearest ancestor `container-type`
  (page root / `.mdm-ui-pages` / modal wrapper), which every consumer already
  provides.
- Collapse toggle (2026-12-05): the filter box can be hidden down to a single
  toggle link via a new `initiallyCollapsed` prop (default `false` = expanded).
  The toggle is a bare muted link (`#555`, hover → `--mdm-color-link`, hover only
  — `:focus` deliberately does not highlight) absolutely positioned in the
  banner's top-right padding corner, so it never moves between states; the
  collapsed banner keeps its padding but drops its border to transparent.
  Default-collapsed consumers: the welcome-page compact lists
  (`page_files_local_list/component_records_compact.js`,
  `page_revisions_list/component_records_compact.js`) and the git-status modal
  (`apptab_welcomeview/component_list_records_from_git_status.js`). Primary
  lists (Files / History / Disk-usage / revision-files / compare) stay expanded.
- Collapsed summary (2026-12-05): when the box is collapsed, the banner is a
  flex row — a muted `#444` summary on the left and the "Show filtering" toggle
  on the right. The summary always shows `Page <n> of <m>` (current page of
  total pages); while at least one filter field has a non-empty value it also
  appends `; filtering: shown <x> of <y>` (records passing the filter / total
  records). `hasActiveFilters` reads each column's stored filter value (text →
  `{ text, regex }`, number/datetime → `{ from, to }`); the toggle switches from
  `position: absolute` to `static` (a flex item) only in the collapsed state.
  The summary carries `margin-left: -15px` to cancel the banner's 14px padding
  + 1px border, so it sits flush with the page content edge (the toggle keeps
  the same right-edge position in both states).
- Bottom pagination stays visible when collapsed (2026-12-06): the collapse
  toggle no longer hides the bottom page-number bar — its `v-if` is now just
  `pagination.length > 1`. The bar is reformatted as a standalone banner: a 15px
  top margin (`--mdm-space-0-5x`), the banner's own 14px padding above and below
  the page bars, and its `Page:` label is absolutely positioned (`top: -11px`)
  across the top border like a fieldset legend so it no longer adds a row of
  height. The same standard-padding fix was applied to the top banner's page
  bar: the shared `.nav-page` -5px vertical margins are neutralized to `0` on
  `.mdm-ui-recordsfilter-pagination` (both bars) and the wrapped-row gap
  compensation is reset to `row-gap: 7px`.

## File picker component (frontend)

- `src/frontend/app_js/src/common_components/input_filepicker/` is a shared
  file/folder picker (`component-input-filepicker`, registered in `app.js`),
  modeled on `input_datetime_range`. The component is a **real, editable text
  input** (wrapper `.mdmreport-control.mdm-ui-filepicker-input` + chrome-less
  inner `<input>`, same shape as `input_regex_text`); typing/pasting a path
  updates the model directly via `input`/`update:modelValue`. Clicking the input
  (or the **Browse** button) opens the popup
  (`widget.js` → `.mdm-ui-control-popup-window.mdm-ui-filepicker-window`), whose
  result is written back into the input; the popup is a `<form>` whose native
  `submit` (Enter in the address bar or the primary button) resolves the
  promise, and Cancel rejects with null (the project modal idiom: non-Error =
  cancel).
- API: `value`/`modelValue` (a path string), `mode` (`'directory'` default |
  `'file'`), optional `validate(path) → errorMsgOrNull`. On select it emits
  `input`/`update:modelValue` + `change`, exactly like the range pickers.
- Popup layout: address-bar input **first** (auto-focused, so "paste path +
  Enter" is minimal effort), an Up button, quick roots (drives on Windows, `/`
  + home elsewhere), the browsable list, then Select/Cancel, then a grey `#888`
  status bar showing the current folder (flush with the buttons). The address
  bar is a `cd`-style prompt, **not** a mirror of the current path: it starts
  blank and is cleared after each navigation. Typing a path and pressing Enter
  **navigates** into it (like `cd`/`Path(base) / entered`): a relative path
  (`tmp`, `.`, `..`) resolves against the folder currently shown, an absolute
  path is used as-is; in `file` mode a file path still selects it. The
  Select button commits the folder currently shown (directory mode) or the
  selected file (file mode). Surrounding quotes from Windows "copy as path" are
  stripped frontend-side and again by the backend; `~` is expanded backend-side.
- Backend endpoint `/componentslib/filepicker` (new
  `src/frontend/endpoints_componentslib/endpoints_filepicker_path.py`,
  `handle_request_filepicker_endpoint`): `GET ?path=<abs|rel>&base=<current>`
  lists a directory (folders first) or describes a single file, `GET .../roots`
  serves quick roots, missing path → 404, unreadable directory → 403.
  `_resolve_path(raw_path, base)` resolves relative paths against `base` (the
  picker's current folder) when provided, else against the process CWD.
  Registered in `src/frontend/endpoints.py` and `src/endpoints.py`
  (`re.compile(r'/componentslib/filepicker\b(.*)')`).
- Security gate: before any filesystem work the endpoint calls
  `assess_request_security(net_request_handler, requested_path, app_data)` from
  the new
  `src/frontend/endpoints_componentslib/security_accessing_filesystem.py`
  (the single place for future security measures) and returns 403 with the
  reason when the assessment is `allowed=False`. Current (basic) checks: the
  client address must be loopback and the server must be bound to `localhost`.
  The endpoint is GET-only (405 otherwise) and returns only entry metadata
  (name/path/type/size/mtime) — never file content, never writes.
- Gotcha: the popup is a flex column whose `.mdm-ui-filepicker-list` is the
  only flexible child (`flex: 1 1 auto; min-height: 0`). The status bar must
  carry `flex: 0 0 auto`, otherwise its `overflow: hidden` (needed for
  `text-overflow: ellipsis`) makes its automatic `min-height` 0 and, when the
  list is tall (e.g. the home dir on first open), flexbox shrinks it to a
  couple of pixels and clips the path — it then only reappears after navigating
  into a shorter folder.
- Wired into the bulk-restore choose-path modal
  (`component_bulk_restore_choose_path_modal.js`) as
  `<component-input-filepicker v-model="formFields.dest" mode="directory"
  class="mdmreport-control" ...>`, and added to `page_test_input_types` (both
  folder and file mode).

## Version compare page (frontend)

- `src/frontend/app_js/src/app/page_version_compare/` renders the "compare
  revisions" diff. It shows a two-column commit-summary block
  (`.mdm-git-gui-historydiff-revision-info`) above the diff records: `Left`/`Right`,
  each with hash, author, date/time and commit message (author/date/message are
  only rendered when present, via a `hasText` helper returned from `setup`).
  The commit message field renders inline like the other fields ("Commit
  message: …"); its earlier boxed / green-left-bar styling
  (`.revision-field-message .value`) was removed.
- Metadata is looked up from `repoStatus.historyData.history` (the same
  `git log --pretty=format:%H%x1f%an%x1f%s%x1f%ad` payload the history overview
  uses), so no extra git call is made. `worktree`/`index` are handled as
  local-only entries (label shown in full highlight, no author/date/message).
- The block stacks on narrow widths and goes `1fr 1fr` at
  `@container (min-width: 700px)`; the root `.mdm-git-gui-historydiff` gained
  `container-type: inline-size` to provide that container query.
- Each banner is wrapped in a `.revision-column` with a prev/next navigation
  link *above* it: the left banner gets "<i class="ri-arrow-left-long-line"></i>
  compare with prev" (navigates to `cmp/prev/left`), the right banner gets
  "Compare with next <i class="ri-arrow-right-long-line"></i>" (navigates to
  `cmp/right/next`). `prev` is the revision just older than the left hash, `next`
  is the revision just newer than the right hash, both read from the newest-first
  `repoStatus.historyData.history`. The links are always rendered and only
  `visibility: hidden` when there is no prev/next (or the hash is `worktree`/
  `index`), so the reserved slot keeps the layout from jumping between pages.
- Each `Left`/`Right` heading (`revision-title`) also carries a folder icon link
  (`.ri-folder-open-line`, class `.revision-files-link`) that opens
  `history/:hash/files` for that side's revision. It is muted `#666` and turns
  green (`--mdm-color-green`) on hover only; it is not rendered for the
  local-only `worktree`/`index` entries.
- The revision-files page (`page_files_within_revision_list`, route
  `history/:hash/files`) has a matching "Compare with previous" link below the
  commit-message field (same indent, muted `#666` → standard link color on
  hover). It navigates to `cmp/prev/hash` and, like the compare-page links, is
  always rendered but `visibility: hidden` when the revision has no older
  neighbour.
- A `git diff --stat`-style block (`.mdm-git-gui-historydiff-stat`) sits between
  the commit-summary banners and the records filter. It is produced with **no
  extra git call**: the existing `git diff` was changed from
  `--raw -z --no-abbrev -M` to `--raw -z --stat --no-abbrev -M`, which makes git
  emit the NUL-separated `--raw` section first and then the newline-separated
  `--stat` section in a single invocation. Parsing lives in `parse_diff_outputs.js`
  (`parseDiffOutputs` → `{ records, statLines }`). The block is plain monospace
  text (`white-space: pre`), so it keeps git's own compact two-column
  `path | count bar` layout and summary line.

## Streaming jobs (pipe) model

- Canonical reference: `docs/streaming-jobs.md`. Long-running work is modeled as
  **jobs** (`src/cli_proxy_caller`), each with an id, a status, and a promise the
  frontend polls. A multi-step task is a **pipe** of jobs
  (`producer | consumer | …`), each running concurrently.
- Four job kinds, all looking identical to the frontend: sync
  (`subprocess.run`), interactive (`subprocess.Popen`), pure-Python fn
  (`fn(stdin, stdout, stderr, *args)`, used by `output_postprocessors` such as
  `tar`/`textconv`), and multi-input pure-Python fn
  (`fn(stdin_streams, stdout, stderr, *args)` where `stdin_streams` is a list of
  upstream stdout streams, registered in the shared `output_postprocessors`
  registry such as the minimal `diff` participant).
- Golden rule: **consume before await** — start draining the next participant's
  output *before* awaiting the current one's completion, else the producer fills
  its OS pipe buffer and deadlocks. The frontend expresses this by awaiting
  `promiseDownloadLinkReady` → `fetch`/`PUT` first, then a single
  `Promise.all([...])` at the end (never in creation order).

## Uniform job handle (frontend)

- `cli.js` (`cliCommand`) now **always returns a single "handle"** object (was: a
  bare promise for sync vs a live object for interactive). The handle is formed
  synchronously and exposes a small uniform vocabulary: lifecycle
  (`promise`/`promiseDownloadLinkReady`/`subscribe(fn)`/`terminate()`), data sinks
  (`stream()`/`toBytes(name)`/`toText(name)`/`pipe(dest)`/`join({inputs,processor,args})`),
  and `sendInput(input)`/`getDownloadUrl(name)`. Each sink encodes the
  consume-before-await golden rule internally (it awaits `promiseDownloadLinkReady`,
  not completion, before draining).
- Legacy method names still exist and remain in use by `page_test_backend_jobs`
  and `page_pack_list_objects`: `getData`, `configureStdoutReaderPipe`,
  `downloadFullStdout`, `terminateJob`, `sendInput` (superseded by `stream`/`pipe`/
  `toBytes`/`terminate`; migrate as those pages are touched). `subscribeUpdates`
  was renamed to `subscribe`.
- `helper_functions.js` gained `triggerDownload(url, filename)` (the single `<a
  download>` builder); the three file-list download buttons now use it.
- Migrated to the sinks: `git_cat_file` (`catFileBinary`→`toBytes`,
  `catFileTextconvRawtext`→`pipe`+`toText`), `git_status` (`downloadFullStdout`→
  `toBytes`), `page_version_compare` (hand-rolled `fetch`→`toBytes`), and the three
  download components (`<a>` dance→`triggerDownload`).
- Every entry point now returns a `jobData` handle (uniform shape). The base
  `_executeGitCommand` returns the live handle immediately; the sync
  `executeGitCommand` wrapper awaits completion internally (so it resolves with the
  final handle, and its semaphore slot is held until the command finishes — this
  preserves the concurrency cap of 5 that `page_pack_list_objects` relies on), while
  the async/binary/batch wrappers return the live handle immediately.
  `docs/streaming-jobs.md` documents the new contract.
- The scratch file `docs/frontend-fetch-and-prep-data-conventions.md` was removed
  (provisional, not persisted); its model description is folded into the history
  notes above.

## Job memory monitoring (`cli_proxy_caller/perf.py`)

- `get_jobs_perf_stats()` returns a JSON-safe per-job + total memory-footprint
  snapshot of `context.jobs`, exposed via the `/perf` endpoint tree
  (`handle_perf` in `src/frontend/endpoints_app_path.py`, route in
  `src/endpoints.py`): `/perf` lists resources, `/perf/cli_jobs` serves the job
  stats, and `/perf/network` serves the `get_webserve_log_records` getter from
  `config['iface']`.
- `deep_size` is a stdlib-only deep-size estimator: it walks containers,
  dataclass `__dict__`/`__slots__`, and — crucially — function `__closure__`
  captures, because a `stdout_reader` closure is where buffered output (e.g. a
  `subprocess.run(capture_output=True)` result) is pinned. It never walks
  `__globals__`/`__class__`.
- It measures *footprint*, not *throughput*: child-process memory (`Popen`) and
  kernel pipe buffers are counted only as their small Python wrappers; total
  bytes passed through a stream would need an instrumented counter, not a
  snapshot.
- `BytesIO` already reports its buffer via `getsizeof`; only `memoryview` needs
  `nbytes` added. `str`/`bytes`/`bytearray` payloads are exact.
- No-retention guarantee: measuring returns only ints/strings and holds refs only
  for the duration of the call, so it can't extend a job's lifetime (covered by
  `tests/test_cli_proxy_caller_perf.py`).
- Improvement in `handle_run_cli_command.py`: the binary reader now caches a
  single `BytesIO` and captures only the buffer (not the whole `subprocess.run`
  result), so the raw `result.stdout`/`result.stderr` bytes are released when the
  handler exits instead of being pinned by the reader closure.

## Job GC

- `src/cli_proxy_caller/gc/jobs.py` removes a finished job from `context.jobs`
  once its `execution_finished_at` is older than `JOB_TTL` (5 min), or when
  `flag_for_deletion` is set (never for jobs still running — `finished_at` must
  be set first).
- GC used to run only when a request-facing function (`exposed.py`) enqueued a
  `"gc"` message into `job_message_queue`; with no new requests, stale jobs would
  linger forever. Now `src/cli_proxy_caller/gc/loop.py` starts a daemon thread
  (`initiate_gc_loop`, exported from `cli_proxy_caller/__init__.py`, started once
  in `main_gitgui_program.py` next to the worker loop) that sleeps
  `GC_SCAN_INTERVAL` (1 min) and calls the same `gc(context.jobs)` directly — so
  a stale job is removed within `JOB_TTL + GC_SCAN_INTERVAL` at most even when
  traffic stops. The request-time `"gc"` enqueues were kept for prompt cleanup
  (e.g. on `terminate_job`).
- Concurrency fix shipped along with it: `gc()` now deletes with
  `jobs.pop(job_id, None)` instead of `del jobs[job_id]`. With 3 workers +
  the periodic thread, concurrent gc passes were possible before; `pop` makes
  deletion idempotent. Covered by `tests/test_cli_proxy_caller_gc.py`.

## History data lifecycle (frontend)

- `repoStatus.historyData` (`history`, `head`, `lastUpdatedAt`) is the shared
  git-log cache, owned by `common_app_features/git_history`. Two fetch entries:
  `repoActions.updateHistory()` (force) and `repoActions.ensureHistoryFresh()`
  (fetch only when `history` is missing or older than `HISTORY_TTL_MS` = 60s).
- Refresh triggers: every History page calls `ensureHistoryFresh()` on
  mount/hash-change (deep-links); the History tab layout
  (`apptab_historyview/index.js`) calls it on `onActivated` (re-entering the
  tab); `useGitHistory` registers `window focus` / `visibilitychange` listeners
  (external commits); and an in-app `git commit` (`pane_main_status.js doCommit`)
  forces `updateHistory()` + `getStatus()`.
- The three domains are deliberately NOT unified: `repoExistsData` is a pre-git
  "should we call git at all" gate, and `statusData` / `historyData` stay
  separate caches, each with its own fetch + `lastUpdatedAt`.
- Gotcha (issue #89): in a repo with **no commits yet**, `git log` exits 128 with
  `fatal: your current branch '…' does not have any commits yet`. `updateHistory`
  must treat that as an *empty* history and assign `historyData.history = []`
  (plus `lastUpdatedAt`) — the earlier code only `return`ed the parsed empty list
  without storing it, so `historyData.history` stayed `undefined` and the History
  page hung on "Querying data, please wait..." instead of showing the
  `worktree`/`index` rows. Fixed 2026-12-26.
- Follow-up (issue #89): the `worktree`/`index` rows are derived from
  `repoStatus.statusData.status` (the `index` row appears only when a record has
  `index !== '.'`). History only fetched `history`, never `status`, so on a
  *direct refresh* of the History tab (no welcome page to call `getStatus()`) the
  staging-area data was missing and the `index` row was dropped.
  `page_revisions_list/index.js` now also calls `repoActions.getStatus()` on
  mount in the full (non-compact) list view — the compact welcome pane is
  excluded because it doesn't render the `index` row and the welcome page already
  fetches status. Fixed 2026-12-26.
- Compare controls (the per-row Left/Right radio boxes + the top "Compare
  selected versions" form) are hidden when fewer than two entries are actually
  selectable for comparison. The "which hash can be Left/Right" rules now live in
  `page_revisions_list/compare_rules.js` (`canBeComparedLeft` /
  `canBeComparedRight` / `isComparable` / `hasStagedChanges` /
  `countComparableEntries`), shared by the radio box component, the records
  component, and the page. `page_revisions_list/index.js` computes
  `showCompareControls = countComparableEntries(...) >= 2` and passes it down;
  `component_record.js` renders the radios only when it's true. To make
  "worktree" comparable later, edit the two `NOT_COMPARABLE_*` lists in
  `compare_rules.js` — the count then updates everywhere automatically.
  Fixed 2026-12-26.

## Known gotchas

- The CSS rules tolerate two naming conventions — `mdm-*` (current) and the
  legacy `mdmreport-*` (report feature "built first"). A mild tension with
  "one obvious way to do it", justified in the rules by reading `mdmreport-`
  as brand `mdm` + feature `report`.
- `build_templates.py` (build-time tool, repo root) and
  `src/frontend/endpoints_html_paths/template/make_html.py` (bundled) are plain imports — neither is
  an entry-point module. `build_templates.py` uses absolute `src.*` imports (it
  always runs as a script), and `make_html.py` uses relative imports, keeping
  only its `is_in_pinliner()` dev-vs-bundle asset-sourcing choice
  (`from . import template` in dev vs
  `from .GENERATED.TEMPLATE_COMPILED import TEMPLATE` in the bundle).
- `.mdmreport-controls-group` carries negative side margins to cancel the 7px
  side padding that its `label`/`legend` children add. Only use it for that
  label+control pattern. A group holding a bare full-width control (e.g. a
  single `<input class="mdmreport-control">` or a row of `.mdmreport-control`
  buttons) must add `mdmreport-controls-group-nonegmargin`, or the negative
  margins make the control 14px too wide and any `overflow` ancestor (like the
  modal `.mdm-git-ui-modal-inner`) clips its left/right borders. Note the
  component CSS `margin: 0` overrides (e.g. in `style_bulk_restore_form.css`)
  are silently defeated: `app_form_control_adjustments.css` is emitted later in
  the bundle with equal specificity, so its `-7px` margins win — the
  `nonegmargin` class is the reliable opt-out (it has a `.mdm-git-ui-app`-scoped
  `0,3,0` override).
- Same cascade shape bites modal buttons: the generic
  `.gitgui-modal-form .gitgui-button-close` (in `modals/styles.css`) is emitted
  *after* component CSS, so its `margin: 14px auto 0 0` (the `auto` right
  margin) overrides a component's `margin: 0` and spreads sibling buttons apart
  (one left, one center). Component button overrides must raise specificity,
  e.g. `.git-repo-modal-form-bulk-restore-choose-path .buttons-confirm
  .gitgui-button-close { margin: 0 }`. This concerns the confirm/cancel *pairs*
  (bulk restore, init-paths) that still use `gitgui-button-close`; the dedicated
  bottom Close buttons now use `mdm-btn mdm-modal-close` instead.
- `myers-diff` (`repoActions.diff`) defaults to `compare: 'sequence'`: arrays are
  compared element-by-element and strings character-by-character. String
  line/word splitting is opt-in via `compare: 'lines'` / `compare: 'words'`
  (`compare: 'chars'` is an alias for `'sequence'`). `diffview.js` relies on this
  default for its array inputs; the terminal `grabAdditionsFromCommandString`
  slices `rhs` by `at`/`add`, which are character indexes under the default
  (line mode would mis-slice).
- When force-updating an annotated tag (`git tag -f -a <tag> <object>`), the
  `<object>` must be the **commit** hash, not the tag object hash. `git rev-parse
  v0.018.000` returns the *tag object* id; use `v0.018.000^{}` (or `^{commit}`)
  to peel to the commit. Pointing a tag at another tag object makes a nested
  "tag of a tag", so `git show` prints both messages.
- The record-grid system (`common_components/css_grid/styles.css`) is
  **mobile-first but only half-automatic**: `.mdm-ui-records` is `1fr` (single
  column) by default and becomes a multi-column `max-content` grid at
  `@container (min-width: 500px)`. Each `.mdm-ui-record` is a `subgrid` spanning
  `1 / -1`, and fields are placed by the `.mdm-ui-record-col-N` classes. But the
  `col-N` placement is **not** collapsed on narrow containers by the shared CSS —
  each list's own stylesheet must override the fields to `grid-column: 1 / -1`
  inside a narrow `@container` query, and must gate its multi-column
  `grid-template-columns` behind a wide `@container` query (an *unconditional*
  multi-column rule makes the subgrid always that wide, so the `col-N` fields
  stay on one row and overflow). Two valid narrow-container strategies:
  (a) stack fields with `grid-column: 1 / -1` in a narrow `@container` query
  (history list does this at 900px), or (b) keep one row but `display: none` the
  size/timestamp columns in a narrow `@container` query and give the flexible
  column `minmax(0, …)` + `overflow-wrap: anywhere` so its text wraps (the files
  list now uses this). `page_files_within_revision_list/style.css` still has the
  unconditional-grid anti-pattern.
- `filter_records_form` pagination: `.nav-page` vertical margins are now
  neutralized to `0` (scoped to `.mdm-ui-recordsfilter-pagination`, i.e. both the
  top and bottom bars), so the page bars sit flush against the banner's standard
  14px padding; wrapped rows use a plain `row-gap: 7px`.
- **Keep-alive form:** the naive `<keep-alive><router-view/></keep-alive>` does
  NOT work — `RouterView` renders the matched component *inside* itself, so that
  caches the `RouterView` instance (not the page) and page state is lost. Use
  the `v-slot="{ Component }"` + `<component :is="Component">` form. Also do
  **not** key a keep-alive'd `<router-view>` by `$route.fullPath` (one cached
  instance per folder step); params-only changes already reuse the same
  instance, and each routed leaf is a distinct component, so no `:key` is
  needed. Kept-alive components fire `onActivated` (not `onMounted`) on return.
- `updateHistory` runs plain `git log` (no `--all`), so `historyData.history`
  only contains commits reachable from `HEAD`. Comparing a revision not
  reachable from `HEAD` therefore shows no author/date/message and no prev/next
  links, even with a correct lifecycle. Undecided whether to widen the log and
  how to present such records (e.g. highlight in red) — logged, not implemented.
- GitHub API work from this machine: there is a working `github.com` credential
  for `The-city-not-present` in the macOS keychain (`git credential fill`). The
  system Python 3.13 fails TLS cert verification (`CERTIFICATE_VERIFY_FAILED`),
  so call the API with `curl`, not `urllib.request`.
- The helium-devtools MCP drives its own Chrome instance (separate from the
  user's "main" Chrome), so a GitHub login in the user's browser is not visible
  to the MCP browser — cookies are not shared.
- Every new backend endpoint must also be added to the Vite dev proxy
  (`src/frontend/app_js/vite.config.js`); otherwise `npm run dev` serves the SPA
  `index.html` for it and `response.json()` fails with `Unexpected token '<'`.
  The file picker added a `/componentslib` proxy entry for
  `/componentslib/filepicker`.

## History

Decisions and events with ongoing relevance, newest first.

- (2026-12-21) **History record card: hash on its own line.** In the full-view
  history record (`page_revisions_list/component_record.js`),
  `.history-record-card` now splits into `.history-record-card-hashline`
  (hash + the HEAD/worktree/index notes) and `.history-record-card-content`
  (commit message + date/author meta). The hash and notes moved out of
  `.history-record-card-main` into the hashline, so the grey card visual styles
  (background/border/radius/padding) now live on `.history-record-card-content`
  and only the layout properties (`grid-column`, `display: flex`, `flex-direction`,
  `min-width`, `padding: 0`) stay on `.history-record-card`. The hash line keeps
  the white page background and muted `#666` text; the grey card starts below it.
  The extended 17px top margin on `.message` is removed (the card's top padding
  now provides the gap) and the meta `margin-top` is reduced 17px → 7px; the note
  `.footnote` colour is lightened `#999` → `#aaa`. The hashline's side padding is
  `9px`/`15px` (one pixel wider than the card's `8px`/`14px`) to compensate for the
  content card's 1px border, keeping the hash and the commit message aligned. The
  content card's `border-radius` is `5px`, and the gap between records
  (`margin-bottom` on the non-compact `.history-record`) is `10px`. A `hasContent`
  computed (`hasMessage || (!isWorktree && !isIndex)`) drives a `v-if` on
  `.history-record-card-content`, so the worktree/index records — which have no
  commit message, date or author — no longer render an empty grey card.

- (2026-12-07) **Replay is now also the force-compute button.** The separate
  "Click to calc diff (N lines)" button in `diffview.js` is gone. The memory-save
  gate still applies to the *automatic* load on mount (`run(false)`), but an
  explicit user Replay (`reloadKey` change → `run(true)`) bypasses the gate and
  computes the diff immediately. When the automatic load is gated, `diffview.js`
  renders a plain note (`Diff not computed (N lines). Click Replay above to show
  it.`) instead of its own button; the single Replay button in
  `component-textconv-processor-select` is the action in both the normal and the
  gated scenarios. Removed the now-dead `.memorysave-form .gitgui-button-show`
  CSS.

- (2026-12-07) **Textconv dropdown now shows the real processor and hides `auto`**
  once the fetched headers identify one. `select_textconv_processor` no longer
  always renders an `auto` option: it renders `auto` only while `modelValue` is
  empty or not a recognized processor key (the recognized value is shown instead).
  The revision-compare per-file diff record (`component_record.js`) now also
  reflects the actually-used processor back into the dropdown (it previously kept
  `auto`): it records each side's `headersRecognized.type` and commits a value when
  a single blob side exists (added/deleted/type-changed) or when both blob sides
  agree (differing pairs stay `auto`, which is also the correct re-run mode).
  Replay resets the recorded types so a fresh run recomputes the selection.

- (2026-12-07) **Textconv processor is selectable + replayable in the UI.** The
  backend now exposes the registered processor type keys via
  `config['info']['textconv_processors']` (new `list_textconv_processor_types()`
  in `src/textconv/__init__.py`, sourced from the `processors` registry). A shared
  component `common_components/select_textconv_processor` (registered as
  `component-textconv-processor-select`) renders a `<select>` (default `auto` =
  resolve by extension/magic/heuristic, plus each registered type) and a Replay
  button; it emits `update:modelValue` + `replay`. The file viewer
  (`window_fileviewer`) and each per-file diff record
  (`page_version_compare/component_record.js`) use it: pick a processor + Replay
  re-runs the fetch/prepare via `catFileTextconv(..., { processor })`. The file
  viewer reflects the actually-used processor back into the dropdown after a fetch
  (`headersRecognized.type`). The diff view (`diffview.js`) gained a `reloadKey`
  prop and a `run()` (extracted from `onMounted`, with a re-creatable memory-save
  gate) so a replay re-fetches both sides and recomputes the diff. The processor
  list currently includes the full registry (incl. placeholders `spss`/`csv`/
  `image` and the `office` alias to markitdown) — undecided whether to filter those
  out of the UI.

- (2026-12-07) **Frontend fetch/prepare conventions + replayable file viewer.**
  Established the frontend fetch/prepare conventions: `repoActions` holds only
  cross-component-reusable capabilities — shared-state
  writers (`getStatus`, `updateHistory`/`ensureHistoryFresh`, `updateGitRepoExistence`,
  `gitignoreRead`) plus reusable per-invocation operations (`executeGitCommand*`,
  `catFileBinary`/`catFileTextconv`, `textconv`, `diff`, `createModal`, `logError`);
  single-consumer fetches (worktree dir list, one-revision `ls-tree`, one-pair
  `git diff --raw --stat`) stay in their component. Added `useLoadTask`
  (`common_vue_helpers/use_load_task.js` + Vitest): the uniform component-local
  wrapper around one operation (`execute(...args)` forwards args / `reset()` /
  `{data,error,isBusy,hasRun,notReady}`), holding `data` so a task is replayable
  with different params. `catFileTextconv(resourceSpec, filename, params)` now takes
  `params.processor` → pipe arg `textconv --processor <key>`; backend
  `textconv_from_stream`/`textconv_from_data` gain `processor_override` (validated
  against the `processors` registry, `processor:` header emitted),
  `make_textconv_output_processor` parses `--processor`; regression tests in
  `tests/test_textconv_processor_override.py`. The file viewer modal
  (`window_fileviewer`) no longer receives pre-fetched `contentAsText`/`headers`/
  `size` — it fetches via `catFileTextconv` itself through `useLoadTask`, so it is
  configurable (`params.processor`) and replayable; its three callers (worktree
  record, compact record, revision record) now open it with
  `{ resourcepath, onDownload }`. Download stays a caller-supplied `onDownload`
  callback (UI, not an engine operation — no `catFileDownload`). "When to replay"
  (lifecycle/refresh) is a separate, still-deferred concern.

- (2026-12-07) **`useLoadTask` rename + async-load review.** Renamed `useFetchTask`
  → `useLoadTask` (`common_vue_helpers/use_load_task.js` + its Vitest), the
  `window_fileviewer` consumer, and the fetch/prepare conventions doc, to reflect
  the broader "load one piece of data" meaning (the contract — `execute`/`reset`/
  `{data,error,isBusy,hasRun,notReady}` — is unchanged). Reviewed every component
  for the "async op → busy → error → data" shape: the ajax-page-view window
  (`background_nav_links_enhancer/window_component.js`) now uses `useLoadTask`;
  shared-resource readers (`page_files_local_list/component_records*.js`,
  `page_revision_detail`, welcome view) and user-action writers (stage/commit/
  bulk-restore/terminal/execute) intentionally stay off it (per the conventions
  doc); the multi-op loaders (`page_version_compare/component_record.js` +
  `diffview.js`, `page_pack_list_objects/{index.js,component_statistics_pane.js}`,
  the filepicker widget) remain on `docs/roadmap.md` as follow-ups.

- (2026-12-07) **History data lifecycle.** History is now fetched on demand and
  refreshed on tab re-entry, window focus/visibility, and after an in-app
  commit. The compare page deep-link bug (no author/message/prev-next) is fixed
  by having it call `ensureHistoryFresh()`. Domains kept separate (no
  git-log/status/existence unification). Open concern logged in "Known gotchas":
  `git log` has no `--all`.

- (2026-12-07) **Compare page: folder link back to the revision files view.**
  Each `Left`/`Right` heading on `page_version_compare` now has a
  `.ri-folder-open-line` link (`.revision-files-link`) that opens
  `history/:hash/files` for that revision. Muted `#666`, green
  (`--mdm-color-green`) on hover only; hidden for `worktree`/`index`. Covered by
  tests in `page_version_compare/index.test.js`.

- (2026-12-07) **Revision files page: "Compare with previous" link.**
  `page_files_within_revision_list` shows a "Compare with previous" link below
  the commit-message field (same indent, muted `#666` → `--mdm-color-link` on
  hover). It computes `prevHash` (the revision just older than the current one)
  from the newest-first `repoStatus.historyData.history` and navigates to
  `cmp/prev/hash`. When there is no previous revision the link stays rendered
  but `visibility: hidden`, reserving its slot. Covered by tests in
  `page_files_within_revision_list/index.test.js`.

- (2026-12-07) **Compare page: prev/next navigation links above each banner.**
  `page_version_compare` now wraps each `Left`/`Right` banner in a
  `.revision-column` and shows a "compare with prev" link above the left banner
  and a "Compare with next" link above the right banner. `prevHash` is the
  revision just older than `hashLeft` and `nextHash` the revision just newer
  than `hashRight` (from the newest-first `repoStatus.historyData.history`, so no
  extra git call). The links `router.push({ name: 'history-compare', params })`;
  when there is no prev/next (including `worktree`/`index`), the link stays
  rendered but `visibility: hidden` so the slot is reserved and the layout never
  jumps. Covered by new tests in `page_version_compare/index.test.js`.

- (2026-12-07) **Reorganized the HTML page renderers into a package.** The single
  `src/frontend/endpoints_html_paths.py` module is now the
  `src/frontend/endpoints_html_paths/` package: `common.py` holds the shared
  block renderers/helpers (`render_block_banner_config_git_directory`,
  `render_block_header_nav`, `render_block_html_page_navigatation_block`,
  `check_query_string_flag`, `make_default_assets_list`), each page got its own
  `page_*.py` (`page_home`, `page_version`, `page_about`, `page_help`,
  `page_component_licenses`, `page_test`), and the favicon moved from
  `src/frontend/icon.py` to `src/frontend/endpoints_html_paths/app_icon.py`.
  The `src/frontend/template/` package (HTML shell + `templates/` assets +
  `GENERATED/TEMPLATE_COMPILED`) moved inside as
  `src/frontend/endpoints_html_paths/template/`; build-time paths
  (`build_templates.py`, `build.sh`, `components-licenses.json` normalize entry,
  the asset-delivery endpoint import) were updated to match.


- (2026-12-07) **License texts now served from the bundle at
  `/component-licenses/<id>/LICENSE`.** Added
  `build_templates.py --program bundle-license-files-into-py` (reads
  `components-licenses.json`, loads each `license_local` file, writes
  `src/GENERATED/SOFTWARE_LICENSES_FILES.py` with a `_SOFTWARE_LICENSES_FILES`
  list of `{path, url, get_payload}`; the payload is a lazy per-file function
  whose body holds the `repr`'d text). `build.sh` runs it.
  `main_gitgui_program.py` imports it best-effort (required when
  `is_in_pinliner()`) and exposes `config['iface']['get_software_licenses']` (a
  getter, so payloads aren't serialized into `/config`). New endpoint
  `src/frontend/endpoints_component_licenses_path.py` serves the text
  (200 text/plain; 404 unknown; 405 non-GET/HEAD).

- (2026-12-07) **New `/about/component-licenses` page; About page now lists
  licenses.** `src/frontend/endpoints_html_paths/page_component_licenses.py` gained
  `render_component_licenses_html()` (renders `config['software_licenses']` as a
  compact technical listing: h2 "Components", h3 per entry, a `<dl>` of
  `gitgui-lic-*` field rows) and
  `render_page_component_licenses()`; `render_page_about` now appends the same
  listing as a second section. Route registered in `src/frontend/endpoints.py` +
  `src/endpoints.py` (`/about/component-licenses`). Styles scoped under
  `.gitgui-licenses` in `src/frontend/project_specific.css` (modest heading
  sizes, small indents).

- (2026-12-07) **Vendored the missing third-party license texts (compliance gap
  closed).** Downloaded and committed full license texts for the five vendored
  frontend assets that previously had only a short `@license` header or none:
  `vue` (`vue/LICENSE`), `vue-router` (`vue_router/LICENSE`), `marked`
  (`marked.LICENSE`, incl. the bundled Markdown notice) and `normalize.css`
  (`template/templates/normalize.LICENSE`) under MIT, plus `dompurify`
  (`dompurify.LICENSE` = Apache-2.0 and `dompurify.LICENSE-MPL` = MPL-2.0,
  dual). Updated `components-licenses.json`: `license_local`/`license_local_kind`
  now point at the full texts (`full-text`), the five notes were rewritten, and
  the compliance-gap note in `meta.notes` was removed.

- (2026-12-07) **Unified the pane top spacing.** `.mdm-ui-tabbed-panes-inner`
  top padding doubled from 14px to one modular indent step
  (`var(--mdm-space)` = 30px; sides/bottom stay 14px), and every tab page whose
  first element is a leading `<p class="description">` now zeroes its top margin
  so it sits flush against that padding instead of adding the default `1em`
  (14px at the app's base font) or a stray 2px on top. Added the
  `margin-top: 0` rule to `page_revisions_list`, `page_revision_detail`,
  `page_pack_list_objects`, `page_version_compare`; changed
  `page_files_within_revision_list`'s `2px 0` → `0 0 2px`; and gave the Files
  tab's leading `<p>` the `description` class + the same rule
  (`apptab_filesview`). Tools-home / test pages already used `margin: 0 0 15px`.
  Note: the base font is 14px, so the old `1em` top margin was 14px, not 16px.

- (2026-12-07) **Physical "back" button moved out of the tab bar.** The per-pane
  back button (`layout_app_tabs.js` + `layout_app_tabs.css`) no longer sits as a
  leading tab in `.mdm-ui-tabbed-panes-head`. It is now the first child of
  `.mdm-ui-tabbed-panes-inner`, absolutely positioned (`top: 0; left: 0`) so it
  sits in the pane's top padding gap just below the tab line without
  adding a row — showing/hiding it never shifts the tabs above or the content
  below. Icon changed `ri-arrow-left-circle-line` → `ri-arrow-left-long-line`;
  default color `#666`, hover → `var(--mdm-color-green)` with
  `var(--mdm-transition)`. The old `i { font-size: 1.1em }` circle-icon
  compensation was dropped. Arrow sized `1.4em` (was `1.15em`) to read a bit
  thicker/heavier — Remix icon glyphs are vectors, so `font-size` scales the
  stroke width together with the size (the `-fill` variant
  `ri-arrow-left-long-fill` is the "heavier at same size" alternative).

- (2026-12-07) **Bulk-restore success message: destination path is now a clickable copy link.** `component_records.js` no longer builds the success message as one string; it stores `bulkRestoreSuccessDest` + `bulkRestoreSuccessFileCount` and renders the path as an `<a>` wearing `mdm-link-unstyled` (plain-text look, hover-only underline) plus a `bulk-restore-dest-link` class, with `title="Copy to clipboard"`. Clicking it writes the path via `navigator.clipboard.writeText` and shows a small absolutely-positioned `bulk-restore-copy-popup` ("Copied to clipboard") that fades out after ~1.8s. Styles live in `style_bulk_restore_form.css` (component-scoped, so no `common.css` changelog entry).

- (2026-12-07) **Diff settings moved into `config['settings']['diff']`.**
  The four diff constants (`memorysave_lines_limit` = 1000,
  `memorysave_chars_per_line_limit` = 100, `context_include_beforeafter` = 10,
  `context_min_hide` = 10) now live in `src/output_postprocessors/diff/__init__.py`
  as the single source of truth (module constants + a `DIFF_SETTINGS` dict).
  `main_gitgui_program.py` exposes them as the new `settings.diff` config group,
  which flows to the frontend through the existing `/config` endpoint into
  `repoStatus.config`. The frontend `diffview.js` now reads them from
  `repoStatus.config.settings.diff` (with matching local fallback defaults until
  the config arrives) instead of hardcoding them, so the upcoming backend diff
  and the frontend diff use the same values. Covered by
  `tests/test_diff_settings.py`.

- (2026-12-07) **New pipe processor type: multi-input pure-Python function
  (backend-diff infrastructure).** The job/pipe model gains a fourth job kind —
  `multi_input_function` — whose contract is
  `fn(stdin_streams, stdout, stderr, *args)` where `stdin_streams` is a
  non-empty list of upstream producers' stdout streams (multiple "stdins").
  Implemented as: `initiate_from_multiinput_function` in
  `cli_proxy_caller/exposed.py` (action `job:multi_input_function:new_command`),
  the new handler `handle_task_from_function_multi.py` (a sibling of the
  single-input handler, leaving tar/textconv untouched), the shared
  `output_postprocessors` registry, and a `POST /command/join`
  endpoint (`handle_join` in `endpoints_git_command_path.py`) that grabs N
  producers' `stdout_reader`s and attaches one participant. The only participant
  so far is a **minimal** `diff` postprocessor
  (`src/output_postprocessors/diff/`, `difflib.unified_diff`, asserts exactly
  two inputs) used to test the approach; the real backend diff
  (engine/tokenized output/tie-breakers/memory policy) is a separate task.
  Covered by `tests/test_cli_proxy_caller_multi_input.py`. Decision: a **new
  type**, not an extension of `processor_from_function`, so tar/textconv keep
  their exact single-stream contract; arity (length-2) is validated by the
  processor, not the handler. Also updated `docs/diffing.md`'s backend-diff
  "cons" (the "no two-input shape" blocker is now resolved at the infra level)
  and the canonical job-kind docs.

- (2026-12-07) **New `docs/diffing.md` — canonical reference for the diff
  feature.** Documents the two-pass comparison model (coarse line-level pass,
  then a word/token-level re-comparison over *every* region including the
  unchanged ones — which is what surfaces indentation differences); the
  change/context block distinction and context collapsing (prefix + clickable
  "Show N more lines" placeholder + suffix, threshold `2×10 + 10 = 30` lines);
  the current purely-frontend / interface-blocking run location plus the
  worker/backend/combine enhancement options; and the backend-diff pros/cons
  (parallelism vs the single-input pipe model and the double-edged "later point
  of materialization"). Also added to the doc map in `docs/dev-docs.md`.
  Frames compare-revisions as the key/first consumer, with wider usage planned
  across views (e.g. the welcome page's `(show changes)` placeholder).

- (2026-12-06) **Diff view: copy now preserves exact line breaks, exact selection
  offsets, and full (uncollapsed) content.** Browser plain-text serialization of
  per-line block elements is lossy, so: 1) each source line was rendered as its
  own `<p>` (paragraph), which browsers serialize as a *blank line* → double-
  spacing; `LineNum`, `LineTxt` and `LineLinkShowTxt` now emit `<div>` (all carry
  the `code` class), and `styles_diffview.css` re-targets the per-line rules from
  `.diff-outputs p` to `.diff-outputs .code`. 2) empty `<div>` lines are then
  dropped entirely on copy (Chromium emits no newline for an empty block, and a
  `:empty::before` nbsp pseudo-element is not copied), so empty lines are rendered
  with a real zero-width-space (`&#8203;`, U+200B) text node and the `copy` handler
  (`onCopy` in `diffview.js`) strips U+200B from the native `sel.toString()` (which
  is offset-accurate). 3) collapsed context blocks (`... Show N more lines ...`)
  are expanded in the copy: `onCopy` finds the pane side (lhs/rhs) under the
  selection and replaces each placeholder with the block's `partRemoved` lines
  (`lineText(…, side)`), so copying a collapsed diff yields the full source text for
  that side. The handler only intervenes when the selection contains a ZWSP or a
  placeholder, so everything else still copies natively. The fixed
  `height: 18px` + `white-space: pre` rules keep all four columns
  (left/right × line-number/content) vertically aligned.

- (2026-12-06) **Records-filter component: `notReady` columns now lock on first
  interaction.** A column whose data is still being populated (`notReady: true`)
  looks and behaves like a normal filter field until the user first tries to use
  it (click, focus, typing, etc.). That first event is swallowed — the value is
  not changed and no picker opens — and the field re-renders as a disabled/greyed
  box with a rolling-dot spinner overlaid on the right (reusing
  `component-loader-inprogress`). The lock is cleared automatically when the
  column's `notReady` flag flips to `false`, returning the field to its normal
  editable state. The pack page (the only consumer) marks its revision columns
  `notReady` until ls-tree enrichment finishes, so they now visibly lock instead
  of silently accepting filter values for not-yet-populated data.

- (2026-12-06) **Disk-usage page: list now renders from `verify-pack` only, with
  revision info appended incrementally in the background.** The list used to wait
  for the slow per-commit `git ls-tree -r -z` loop (~1 min) before showing
  anything. Now `packObjects` is built purely from `git verify-pack` (fast) and
  shown as soon as git-gc + verify-pack finish (~2 s); the ls-tree enrichment runs
  fire-and-forget afterwards, mutating rows in place. It is chunked (25 commits)
  so Vue flushes once per chunk, and the existing 5-way git-command semaphore
  parallelizes the ls-tree calls. Blob rows without revision info yet show a
  `<component-loader-inprogress>` spinner while `!historyAppendDone`. Because the
  list is verify-pack-only, the ~57 gitlink (submodule) phantom rows are gone
  (they were ls-tree-only keys). "First assignment wins" = newest revision,
  because `historyData.history` is newest-first (`git log`, no `--reverse`). The
  filter form now normalizes a per-column `notReady` flag (boolean, default
  `false`); the pack page marks revision columns `notReady` until enrichment
  finishes. The filter component renders such columns as normal until the first
  user interaction, then locks them to a disabled/greyed spinner state until the
  flag clears (see the records-filter History entry above).

- (2026-12-06) **Disk-usage page: object-type explanation text added.** Each
  pack-object record now shows a muted `#888` explanation next to its object
  type on wide containers (`@container (min-width: 700px)`): blob → "contents
  of some file, from historic version or current", commit → "commit details,
  reference to root tree, parent, author, etc...", tree → "files metadata,
  directory structure", tag → "annotated reference to a commit/tree/blob/
  another tag". Hidden on narrow containers and in print (normal visible text,
  not `sr-only`). Gotcha found while verifying: `initParseHistory` matches
  `git ls-tree` gitlink entries (`160000 commit <submodule-sha>`) as `blobHash`,
  so submodule references become rows with **no `objectType`/size fields** (they
  are submodule commit pointers, not pack objects) — ~57 such rows in this repo,
  sorted first (`order: 0`). Pre-existing, unrelated to this change.

- (2026-12-06) **textconv: prefer UTF-8 over ANSI in the markitdown processor.**
  MarkItDown's plain-text converter delegates to `charset_normalizer`, which can
  misdetect a valid UTF-8 file as an ANSI code page (cp1250/cp1252) and render
  "…" as "â€¦" (and "→" as "â†’") in diffs/file views. `src/textconv/processors/
  markitdown/__init__.py` now passes `charset='utf-8'` to `StreamInfo`, so UTF-8
  is the preferred guess. MarkItDown still falls back to its own charset
  detection for genuine ANSI text (the strict UTF-8 guess fails first), and the
  binary formats it also handles (docx/xlsx/pdf/…) never read `charset` at all,
  so nothing regresses. Regression test in `tests/test_textconv_markitdown.py`
  (mocks `charset_normalizer.from_bytes` to force the ANSI misdetection).

- (2026-12-06) **Compare page: commit message now rendered inline; two wording
  updates.** Removed the boxed / green-left-bar styling on the compare page's
  commit-message field (`.mdm-git-gui-historydiff-revision-info
  .revision-field-message .value` in `page_version_compare/style.css`) so it
  renders inline like the other revision fields ("Commit message: …"). Applied
  two roadmap wording updates: the welcome "up to date" message now reads "No
  tracked files were changed since they were last saved in the history." (was
  "No files were changed…"), and the bulk-restore checkbox now reads "Set
  \"filter=data\" tar arg (safety constraint)" (was "… arg (safety constraint)").
  Roadmap item marked done.

- (2026-12-06) **Fixed job `promiseDownloadLinkReady` never rejecting on failure.**
  The compare-diff pipe (`git cat-file | textconv`) hung forever with
  "Querying data, please wait..." when the initial `POST /command` failed (e.g. a
  Vite-dev-proxy 502), because `jobData.promiseDownloadLinkReady` was only ever
  *resolved* (in `pollStatusUpdate` on a `download_url`), never rejected.
  `catFileTextconvRawtext` awaits that promise first, so it never settled and the
  error never reached the inline diff. Fix in `common_defs/cli.js`: reject
  `promiseDownloadLinkReady` both in `pollStatusUpdate`'s catch and in the
  `sendCommandPromise` rejection handler. Also fixed a latent bug in
  `git_cat_file/index.js`: the `!pipeRequest.ok` branch referenced an undefined
  `error`, throwing a misleading `ReferenceError` instead of the real HTTP error;
  it now builds/logs/throws the actual `makeFetchResponseErrorMessage` text. And
  `page_version_compare/diffview.js` `onMounted` now catches the final rejection
  (inner fetch/prepare already set `error`), avoiding an unhandled rejection.

- (2026-12-06) **File viewer: "Download" button in the modal.** The file viewer
  modal (`window_fileviewer`) now shows a "Download" button next to "Close".
  Each caller (`page_files_local_list/component_record.js`,
  `component_record_compact.js`, and
  `page_files_within_revision_list/component_record.js`) builds a `downloadFile`
  callback and passes it as the `onDownload` prop. The modal's `handleDownload`
  awaits it and overlays a spinner (`component-loader-spinner`) on the dimmed
  button (`.mdm-git-gui-fileview-download` is `position: relative`) until the
  action finishes, reporting failures through `repoActions.logError` + the
  in-modal `error` line. Worktree files stream via the `cat` job command
  (`executeGitBinaryCommand(['cat', filepath])`); revision files stream via
  `git cat-file blob <hash>:<path>` — both trigger a browser download from
  `jobData.getDownloadUrl(filename)`.

- (2026-12-06) **Records filter: bottom pagination stays visible when collapsed;**
  **both pagination bars got standard spacing.** The collapse toggle used to
  hide the whole box, including the bottom page-number bar. Now the bottom bar
  renders whenever there is more than one page (`v-if="pagination.length > 1"`),
  so a collapsed list still has page navigation below the records. Its `Page:`
  word was wrapped in a `.mdm-ui-recordsfilter-pagination-label` span and styled
  as an absolutely positioned fieldset-style legend across the top border; a
  15px top margin and standard banner padding replace the previous compact row.
  The shared `.nav-page` -5px vertical margins (which made the page bars sit too
  close to the banner's bottom border) are neutralized to `0` on
  `.mdm-ui-recordsfilter-pagination` for both the top and bottom bars, with
  `row-gap: 7px` for wrapped rows.

- (2026-12-06) **File viewer: "show all headers" link.** Below the "Textconv
  processor: …" line in `window_fileviewer` there is now a muted `#444`,
  underline-free link "show all headers"; on hover it transitions to the standard
  link color (`--mdm-color-link`, `var(--mdm-transition)`), and on click it is
  replaced by the raw textconv header lines (`contentHeaders`, one `<div>` per
  line) so the `extension`/`magic`/`type`/`bytes_consumed`/`hash` values are
  inspectable in place. The header list is indented and padded like the revision
  files view's `.revision-info` block (no bottom margin). Classes:
  `.mdm-git-gui-fileview-headers-toggle`, `.mdm-git-gui-fileview-headers`, and
  `.mdm-git-gui-fileview-header` in `window_fileviewer/style.css`.

- (2026-12-06) **libmagic is optional; `python-magic` is only its wrapper.** Root
  `requirements.txt` includes `python-magic`, but that pip package is a thin
  ctypes wrapper over the native `libmagic` shared library, which pip does **not**
  install on macOS/Linux (on Windows `python-magic-bin` bundles the DLL). Without
  it, `import magic` raises `ImportError` from `magic/loader.py`. This is fine at
  runtime: `src/textconv/detect_magic.py` degrades gracefully (omits the `magic:`
  header, falls back to extension + text/binary heuristics). Install with
  `brew install libmagic` (Apple Silicon: `/opt/homebrew/lib/libmagic.dylib`,
  which `python-magic`'s loader already probes) to enable MIME-based routing.
  Also: pytest ≥ 9.1 changed `importorskip`'s default `exc_type` to
  `ModuleNotFoundError`, so `tests/test_textconv_magic.py` **failed** instead of
  skipped when libmagic was missing; fixed with `exc_type=ImportError`.

- (2026-12-22) **Fixed startup hang from libmagic on Windows (issue #88).**
  `python-magic`'s Windows loader scans `PATH` for any `magic1.dll` /
  `libmagic-1.dll` / `libmagic.dll` and can load an *incompatible* library that
  hangs (spins one CPU core) inside the native `magic_open` call at import time,
  instead of raising `ImportError` — so the `except ImportError` guard in
  `detect_magic.py` never fired and the app wedged before `starting webserver`.
  Fix: `src/textconv/detect_magic.py` now defers `import magic` to the first
  `describe()` call (lazy, cached) and skips it entirely on `win32`/`cygwin`
  (the extension table + text/binary heuristic already cover the common cases
  there); the guard was also broadened from `ImportError` to `Exception`.
  Regression test updated in `tests/test_textconv_magic.py`.

- (2026-12-26) **Fixed office-format extension routing (follow-up to #88).**
  The `matches` extension table in `src/textconv/processors/__init__.py` had
  three bugs that only mattered once libmagic was disabled on Windows:
  `.docs` (a typo for `.docx`), `pptx` (missing leading dot, so
  `Path(filename).suffix` never matched it), and a missing `.xlsb`. On Windows
  (no libmagic) a `.docx`/`.pptx` file is a ZIP container with NUL bytes, so the
  text/binary heuristic reported it as `binary` instead of `markitdown`. Fixed
  the table and added `tests/test_textconv_extension_routing.py` to pin
  extension-only routing.

- (2026-12-06) **Fixed empty-file textconv crash.** The `text` processor
  (`src/textconv/processors/text/__init__.py`) builds its incremental decoder
  lazily on the first chunk; a 0-byte file yields no chunks, so `decoder` stayed
  `None` and the final `decoder.decode(b'', final=True)` raised
  `'NoneType' object has no attribute 'decode'` when viewing an empty file
  (e.g. `src/__init__.py`). The final flush is now guarded
  (`if decoder is not None`); regression test in `tests/test_textconv_text.py`.

- (2026-12-06) **Bulk restore: overwrite + safe-extract options.** The
  bulk-restore choose-path modal now resolves `{ dest, overwrite, filterData }`
  instead of a bare path; `component_records.js` builds the tar pipe args
  conditionally (`--keep-old-files` when overwrite is off;
  `--filter=data`/`--filter=fully_trusted` when supported). The tar output
  postprocessor (`src/output_postprocessors/tar`) now parses
  `--overwrite`/`--skip-old-files`/`--keep-old-files`/`-k` and
  `--filter=<name>`, and extracts member-by-member so existing files can be
  skipped or rejected (Python's `tarfile` has no built-in "skip existing").
  `filter=` support is detected in `assess_python_ver()` →
  `config['info']['tarfile_filter_supported']` and reaches the frontend via
  `repoStatus.config.info`. Regression test:
  `tests/test_output_postprocessors_tar.py` (incl. the error-propagation
  contract that a failed extraction becomes a finished job with
  `exit_code == -999` + non-empty `stderr`).

- (2026-11-09) **Pagination is not reflected in the URL.** A page number is a
  *derived* value (a function of the active filters + sort + records), so a bare
  `?page=N` would be incoherent. Decision: the address bar encodes content
  identity (path, revision hash, compare pair) only; transient view state
  (filters, sort, page) stays out of the URL and is restored with
  `<keep-alive>`.
- (2026-11-08) **Develop on Node 26.** npm 11's own deps and `npm-run-all2` v9
  declare `^22.22.2 || ^24.15.0 || >=26.0.0` (even/LTS lines only), so Node 25
  (non-LTS odd release) is excluded and produced recurring `EBADENGINE`
  warnings.
