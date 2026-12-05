# Maintenance log

> Cross-project maintenance notes. Entries here capture **structural** changes
> that apply to any project sharing this repo's shape — a `launcher` used as the
> key router (`--program <name>`), and `pinliner` producing a one-file bundle.
>
> Repo-specific changes do **not** belong here; they stay in the commit history
> and `docs/project-context.md`. Anything recorded here is meant to be repeatable
> in other projects of the same structure.
>
> Entries are ordered **newest first**.

## How to read an entry

Each entry is a section whose heading reads like a commit subject: it states the
**intent** of the change and **where** the change happens (component/module).
Inside, answer the questions needed to repeat the same update elsewhere:

- **When** — date/time requested and implemented.
- **What & why** — the request and the reasoning behind the chosen approach.
- **Input** — a sample of the code/file **before** the change.
- **Output** — a sample of the code/file **after** the change.
- **Repeat** — a checklist of the exact steps to apply the same convention in
  another project.

Two concepts are easy to conflate, so they are spelled out separately:

- **Invocation modes** — the ways to *start* the program:
  1. from the **bundle** (`python apqa_bundle.py --program X`),
  2. through the **launcher** (`python -m src.launcher --program X`),
  3. **directly** at a starter module (`python -m src.main_ui_program …`).
- **Import selection** — how an entry-point module's `import` statements branch
  on the import context (package vs flat), set by Python via `__package__`. It
  is **not** a 1:1 map of the invocation modes.

---

## Build/run scripts: inline optional dependencies + add run_init.sh/.bat

- **Requested:** 2026-12-05
- **Implemented:** 2026-12-05
- **Where:** `build.sh`, `build_templates.py` (`--program transform-run-script`),
  `example.run.sh`, new `example.run_init.sh` / `example.run_init.bat`, and the
  generated `dist/run.sh` / `dist/run_init.sh` / `dist/run_init.bat`.

### What & why

The `dist/` folder no longer ships a separate `optional_dependencies/` tree of
per-processor `requirements.txt` files. Instead the build step reads each
`src/<feature>/processors/*/requirements.txt` and embeds its specs **inline**
into the generated run scripts, so the live venv installs them best-effort with
no auxiliary files. Two init-only scripts (`run_init.sh`, `run_init.bat`) are
also produced: they only create the venv and install runtime + optional deps
without launching the program.

### Input (before)

`build.sh` copied processor requirements into `dist/optional_dependencies/` and
`transform-run-script` rewrote the source-tree path in `run.sh`:

```bash
# build.sh
for requirements in $(find src/textconv/processors -type f -name 'requirements.txt' | sort); do
    rel="${requirements#src/}"
    dest="$DIST_DIR/optional_dependencies/$rel"
    mkdir -p "$(dirname "$dest")"
    cp "$requirements" "$dest"
done
```

### Output (after)

`transform-run-script` inlines each processor's requirements as quoted
`pip install` arguments at a `GITGUI-OPTIONAL-DEPENDENCIES` marker (single-quoted
in `.sh`, double-quoted in `.bat`, and `.bat` output is written CRLF). The
generated `run.sh` contains:

```bash
if ! "$pythonexecutable" -m pip install 'py7zr>=1.0'; then
    echo "WARNING: optional dependencies for textconv/processors/archive not installed (...)"
fi
```

### Repeat

1. Keep per-feature/processor `requirements.txt` files next to the processor.
2. In `build.sh`, do **not** copy them to a `dist/optional_dependencies/` tree;
   pass a `--src-root` to `transform-run-script` and let it discover + inline
   them into the generated scripts.
3. Provide an init-only script pair (`run_init.sh` / `run_init.bat`) that
   creates the venv and installs runtime + optional deps without launching the
   program, so environment setup can run independently of the program.


## dev_backend.py: color-coded success/failure output (+ TIME_WAIT-safe port check)

- **Requested:** 2026-11-13
- **Implemented:** 2026-11-13
- **Where:** `dev_backend.py`, `src/helper_backend_port.py`,
  `.clinerules/skills/backend/SKILL.md`.

### What & why

`dev_backend.py` prints success messages in **green** and the key failure message
in **red**, following the existing CLI output-coloring convention. Colors are
emitted only when stdout is an interactive terminal and `NO_COLOR` is unset (VT
processing is enabled on Windows 10+), so piped/agent output stays clean. The
fixed-port pre-check in `src/helper_backend_port.py` now sets `SO_REUSEADDR`
(POSIX only) so a port held by a `TIME_WAIT` socket from a just-stopped listener
is no longer reported as "already in use".

### Input (before) — `src/helper_backend_port.py`

```python
def _require_port_available(host, port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, port))
        except OSError as exc:
            raise Exception(...) from exc
```

### Output (after)

```python
def _require_port_available(host, port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if os.name != 'nt':
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
        except OSError as exc:
            raise Exception(...) from exc
```

### Repeat

1. Gate ANSI colors on `sys.stdout.isatty()` + `NO_COLOR` so piped output stays clean.
2. Keep success/error coloring in one small `_success`/`_error` helper pair.
3. Mirror the real listener's socket options (`SO_REUSEADDR`) in any "is the port free" probe.

---

## Dev backend tooling: a cross-platform `dev_backend.py` + a `--browser` launch mode

- **Requested:** 2026-11-13 (agent- and human-manageable backend restarts on localhost:5180)
- **Implemented:** 2026-11-13
- **Where:** repo root (`dev_backend.py`), `src/browser_launcher.py` +
  `src/main_gitgui_program.py` (new `--browser` flag), `.clinerules/skills/backend/`,
  `.clinerules/30-dev-backend-tooling.md`, `.gitignore`, `tests/test_browser_launcher.py`,
  `tests/test_dev_backend.py`.

### Problem

The desktop app is a Python backend + browser UI. The backend starts on
`localhost`, default port 5180, but `find_free_port` **silently increments** the
port when 5180 is taken (`src/helper_backend_port.py` → `find_free_port.py`), while
the Vite dev server hard-codes `http://localhost:5180` as its proxy target.
There was no idempotent way to check/start/stop/restart the backend, no health
check, and no record of which process to kill — so an agent (or a human)
resorted to platform-specific `lsof`/`sudo`/`kill` guessing, sometimes killed
the wrong process, and "start" could appear to succeed on the wrong port.

### Intent

One deterministic, cross-platform control point for the dev backend, usable by
both humans and agents: `status` / `start` / `stop` / `restart` / `health` /
`logs`. Plus a `--browser` flag on the UI program so automation can start the
server without popping a browser.

### Reasoning

- The tool is **Python** (already a hard app requirement), so it is identical on
  Windows/macOS/Linux — no `.sh`+`.bat` pair, and no `lsof`/`sudo` on the happy path.
- A **pid file** is the authoritative record of what `start` spawned (fully
  portable); an OS-specific port→PID lookup is only a *fallback* for a backend
  started outside the tool (e.g. the debugger).
- `start` is idempotent and headless; the agent is pointed at the script via a
  **Cline skill** (on-demand procedure) plus a one-line **rule** (always-on
  pointer), so it stops improvising `lsof`/`kill`.
- The browser-launch decision is extracted to `src/browser_launcher.py` so the
  three modes are testable without importing the heavy UI entry-point module
  (and its `GENERATED/` + `.env` dependencies).

### Proposed plan (as implemented)

1. `src/browser_launcher.py` — `launch_browser_for_mode(mode, url)` with modes
   `launch-system-default-browser` (default), `no-op`, and `pywebview` (raises
   `NotImplementedError`).
2. `src/main_gitgui_program.py` — add `--browser` (choices above, default
   `launch-system-default-browser`); validate `pywebview` early (fail before the
   server starts); call `launch_browser_for_mode` instead of `launch_browser`.
3. `dev_backend.py` — the subcommands above; pid file + port→PID fallback;
   HTTP 200 health probe (HEAD on `/health`); headless start (`--browser no-op`);
   output to `.gitgui-dev-backend.log`.
4. `.gitignore` — ignore `.gitgui-dev-backend.pid` and `.gitgui-dev-backend.log`.
5. `.clinerules/skills/backend/SKILL.md` + `.clinerules/30-dev-backend-tooling.md`
   — tell the agent to use `dev_backend.py` and never `lsof`/`kill`/`sudo`.

### Input (before) — `src/main_gitgui_program.py`

```python
from .webserver_engine.webserve.src.launch_browser import launch_browser
...
    parser.add_argument('--working-tree', type=str, required=True)
    parser.add_argument('--git-directory-location', type=str, required=True)
...
    args = parser.parse_args(*argcs, **kwargs)
...
    launch_browser(f'{config.get("http_address")}/')
    server.run()
```

### Output (after)

```python
from .browser_launcher import (
    BROWSER_MODE_DEFAULT, BROWSER_MODE_NOOP, BROWSER_MODE_PYWEBVIEW,
    launch_browser_for_mode,
)
...
    parser.add_argument('--browser', choices=[BROWSER_MODE_DEFAULT, BROWSER_MODE_NOOP, BROWSER_MODE_PYWEBVIEW],
                        default=BROWSER_MODE_DEFAULT, ...)
    args = parser.parse_args(*argcs, **kwargs)
    if args.browser == BROWSER_MODE_PYWEBVIEW:
        raise NotImplementedError('--browser pywebview is not implemented yet')
...
    launch_browser_for_mode(args.browser, f'{config.get("http_address")}/')
    server.run()
```

### Repeat (to apply the same convention elsewhere)

1. Add a stdlib-only Python dev script at the repo root exposing idempotent
   `status`/`start`/`stop`/`restart`/`health`/`logs` verbs with exit codes 0/1.
2. Record the spawned PID in a gitignored pid file; use an OS-branched
   port→PID lookup (`netstat` on Windows, `lsof` elsewhere) only as a fallback.
3. Health-check via an existing cheap endpoint (HTTP 200), not a new route.
4. Give the UI entry-point module a `--browser` flag whose values include a
   `no-op` for headless automation and a reserved `pywebview` that fails early.
5. Point the agent at the script with a skill (how-to, on demand) + a rule
   (one-line always-on pointer), and forbid `lsof`/`kill`/`sudo` in that context.
6. Add unit tests for the pure parts (mode dispatch, pid-file round-trip, health
   probe, arg parsing) without importing the heavy entry-point module.

---

## Build scripts: install only dev dependencies; split runtime vs dev requirements

- **Requested:** 2026-11-10
- **Implemented:** 2026-11-10
- **Where:** `build.sh`, `requirements.txt`, `requirements-dev.txt`, and the
  `webinput` submodule's `build.sh` / `requirements.txt` / `requirements-dev.txt`.

### What & why

`build.sh` is a *development/build* script. It should only provision the
toolchain needed to produce the bundle (minifiers, the JS bundler, pinliner),
never the runtime dependencies of the produced program. The produced program
runs in its own, separate venv — created by `run.sh` — which installs
`requirements.txt` plus the per-processor optional dependencies.

The old `build.sh` installed the whole `requirements.txt` and then also installed
every `src/textconv/processors/*/requirements.txt`. Processor dependencies are
pure *runtime* dependencies (e.g. `markitdown`, `pywin32`) and have no place in a
build venv. The two domains were mixed, and building pulled in heavy runtime
packages that the bundle never needs.

### Input (before)

`requirements.txt` mixed build, test and runtime packages; `build.sh` installed
all of them and the processor requirements:

```bash
# build.sh (before)
"$pythonexecutable" -m pip install -r requirements.txt

echo "Install optional dependencies for textconv processors (best-effort)"
if [ -d src/textconv/processors ]; then
    for requirements in $(find src/textconv/processors -type f -name 'requirements.txt' | sort); do
        "$pythonexecutable" -m pip install -r "$requirements"
    done
fi
```

### Output (after)

Two requirement files with distinct roles:

- `requirements.txt` — runtime only, shipped to `dist/` and installed by `run.sh`.
- `requirements-dev.txt` — build/test only (`rjsmin`, `csscompressor`,
  `python-dotenv`, `pytest`, `pytest-html`), installed by `build.sh`.

`build.sh` no longer installs processor requirements; it only copies them into
`dist/optional_dependencies/` for `run.sh`.

```bash
# build.sh (after)
"$pythonexecutable" -m pip install -r requirements-dev.txt
```

### Repeat

1. Put only the packages the shipped program imports at runtime into
   `requirements.txt`.
2. Put the build toolchain (minifiers, bundlers) and test frameworks into
   `requirements-dev.txt` and point `build.sh` at it.
3. Remove any per-feature/processor `requirements.txt` installs from `build.sh`;
   keep only the copy-to-dist step so the live `run.sh` can install them.
4. Apply the same split in every submodule that has its own `build.sh`.


## Entry-point imports: replace the three-branch `__name__` split with a two-branch `__package__` split

- **Requested:** 2026-11-04 18:09 MSK
- **Implemented:** 2026-11-04 18:20 MSK (reworked)
- **Where:** entry-point modules (`src/launcher.py` + the `--program` targets);
  the build script and run scripts are covered in the Repeat checklist.

### What & why

The launcher and the starter modules it dispatches to are the only files that
are *invoked* (as `__main__` via `-m`, or imported by the bundle); every other
module is only ever imported. The old code selected imports with a
**three-branch `__name__` split**:

- `if __name__ == '__main__'` — "run as a program",
- `elif '.' in __name__` — "imported as a package",
- `else` — "inlined with no parent package".

That three-branch split is confusing for two reasons: it is **not** the same as
the three invocation modes, and its `__main__` branch meant different things in
different projects (see the three "before" variants below). In practice the
`__main__` branch and the `else` branch always used the **same** flat imports, so
they collapse into one; the only real distinction is *inside a package* vs *no
parent package*, which `__package__` encodes directly.

Plain-script invocation (`python src/X.py`, without `-m`) is **dropped**: making
it work required a `sys.path` bootstrap and non-relative `src.*` imports, which
are not worth it. Supported invocation modes are the bundle and `-m`.

### Input (before) — three variants that grew out of the confusion

Variant A — classical three-branch, flat `__main__` (MDM-Diff-py `src/diff.py`,
commit `7baf51c`):

```python
if __name__ == '__main__':
    from diff_engine import diff_functions       # flat (script dir on sys.path)
elif '.' in __name__:
    from .diff_engine import diff_functions      # relative (package)
else:
    from diff_engine import diff_functions       # flat (no parent package)
```

Variant B — three-branch with `src.` in the `__main__` branch (apqa's original
`src/launcher.py`, to make `python -m src.launcher` work):

```python
if __name__ == '__main__':
    from src.GENERATED.VERSION import _VERSION   # absolute src.* (repo root on path)
elif '.' in __name__:
    from .GENERATED.VERSION import _VERSION      # relative (package)
else:
    from GENERATED.VERSION import _VERSION       # flat (no parent package)
```

Variant C — `_import_module` wrapper (MDM-Diff-py `src/launcher.py`):

```python
def _import_module(flat_name):
    if __name__ == '__main__':
        return importlib.import_module(flat_name)
    elif '.' in __name__:
        return importlib.import_module('.' + flat_name, package=__package__)
    else:
        return importlib.import_module(flat_name)
```

### Output (after) — two branches keyed on `__package__`

```python
if __package__:
    from .GENERATED.VERSION import _VERSION   # relative (package / -m / bundle)
else:
    from GENERATED.VERSION import _VERSION    # flat (no parent package)
```

Each entry-point module repeats this pattern for all its imports (one import is
shown here for brevity). No `sys.path` manipulation, no `src.*` absolute imports.

The bundle entry point is generated by pinliner (not hand-patched):

```bash
python pinliner/pinliner.py src -o dist/apqa_bundle.py --main src.launcher --main-attr main
```

### Repeat

1. **Entry-point modules** (the launcher and every module it dispatches to via
   `--program`) select imports on `__package__`:
   - `__package__` truthy → relative imports (`from .X import …`).
   - `__package__` falsy → flat imports (`from X import …`).
2. Give each starter module an `if __name__ == '__main__':` block that calls its
   entry function, so `python -m pkg.module` works.
3. **All other modules** use plain relative imports only.
4. **Bundle entry point** comes from pinliner `--main <module> --main-attr <attr>`
   (default attr `main`); the build script must **not** append `launcher.main()`.
5. **Drop plain-script support**: do not add `sys.path` hacks or `pkg.*` absolute
   imports to make `python pkg/module.py` work — use `-m` instead.


---

## maintenance-log: add a cross-project log for structural changes

- **Requested:** 2026-11-04 18:12 MSK
- **Implemented:** 2026-11-04 18:12 MSK
- **Where:** `docs/maintenance-log.md` (this file).

### What & why

The same structural conventions (import style, error reporting, output
coloring, argparse conventions, bundling/call conventions) are re-applied in
every project that shares the "launcher `--program` router + pinliner one-file
bundle" shape. Those need one dedicated place, separate from repo-specific
notes (`docs/project-context.md`) and the commit history, so they can be found
and repeated later. This file is that place.

### Input (before)

No dedicated file existed; structural notes were mixed into
`docs/project-context.md` and commit messages.

### Output (after)

`docs/maintenance-log.md` with a scoping header, a "How to read an entry"
format guide, and one section per structural change (**newest first**) — each
section headed like
a commit subject (intent + where) and answering When / What & why / Input /
Output / Repeat:

```markdown
# Maintenance log
> Cross-project maintenance notes. ...

## How to read an entry
- **When** — date/time requested and implemented.
- **What & why** — the request and the reasoning.
- **Input** — a sample of the code/file before the change.
- **Output** — a sample of the code/file after the change.
- **Repeat** — steps to apply the same convention in another project.

---

## <change title, like a commit subject>
- **Requested:** ...
- **Implemented:** ...
- **Where:** ...
### What & why
...
### Input (before)
...
### Output (after)
...
### Repeat
...
```

### Repeat

1. Create `docs/maintenance-log.md` in the repo's docs folder.
2. Add the scoping header + "How to read an entry" guide.
3. Add one section per structural change, **newest first**, in this exact shape.
