---
name: frontend-dev
description: Start the gitgui Vite dev server for fast frontend iteration — npm run dev from src/frontend/app_js (needs Node and a running backend on localhost:5180).
---

# Run the gitgui frontend dev server

The Vite dev server serves the Vue app with hot-reload and proxies every API call
to the Python backend at `http://localhost:5180`. It is the fast path for
iterating on UI code (`src/frontend/app_js`).

## Prerequisites

- **Node** (see `engines` in `src/frontend/app_js/package.json`).
- A **running backend** on `localhost:5180` — use the `backend` skill
  (`python dev_backend.py start`). Vite serves only the frontend and proxies
  `/command`, `/repo`, `/config`, `/health`, `/files`, `/browse`, `/textconv`,
  `/assets` to the backend.

## Start

    cd src/frontend/app_js
    npm run dev

Or use the VS Code task **Frontend-Dev: Start** (Cmd+Shift+P → Run Task).

Vite listens on its default dev port, `http://localhost:5173`.

## Stop

There is no stop verb: the dev server runs in the foreground, so stop it with
Ctrl+C in the terminal where it was started.

## Notes

- Iterating on frontend-only changes: verify with this dev server and don't
  re-run `build.sh` / `py_js_bundler` on every change (see
  `.clinerules/02-frontend-build.md`).
- Keep the backend on 5180 (or update `vite.config.js`) — the proxy target is
  hard-coded there.
