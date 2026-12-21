# Roadmap

## Exact plans

- Something

## Things to consider, reminders, random thoughts

- show tags in history
- (done) reformat history to show hash on separate line (I'll describe what I want, as it's already on separate line, but want it differently)
- (done) Renamed `useFetchTask` → `useLoadTask` (broader meaning).
- Auto value as textconv processor in diff view (for individual files) and file viewer - can we put real value in it - real textconv processor used?
- Review every component so that it actually uses `useLoadTask` for its async-load (busy/error/data) lifecycle — progress: `window_fileviewer` + ajax-page-view window adopted; multi-op loaders (compare diff record, pack view, filepicker widget) still pending.
- For every page, or "self-contained" component, like a file within diff view - add an explicit button to refresh/refetch data
- (mostly done) Manage life cycle of updates. When should we fetch updated history? Previously, deep-linking to a compare-two-revisions URL within the global "History" tab showed no commit message/author and no prev/next links because history wasn't loaded. Now history is fetched on demand (TTL-gated, 60s) by every History page, refreshed when (re-)entering the History tab, when the window regains focus/visibility, and after an in-app commit. Open concern (logged, not implemented): `git log` (no `--all`) only covers commits reachable from HEAD, so comparing commits not reachable from HEAD still shows no metadata — decide later whether to widen the log and how to present such records (e.g. highlight in red).
- (done) Wording updates: "No files were changed since they were last " -> "No tracked files...", "Set "filter=data" arg (safety constraint)" -> "Set "filter=data" tar arg (safety constraint)"
- (done) On file viewer page, add "show all headers" below "textconv: xxx"
- (done) When calling file viewer window, make a callback to download the file, and pass it as props to files viewer, and when it shows itself in a modal window, add a button "Download" next to "Close" that calls that callback (with spinner over button until action finishes)
- On "View files from revision ... Date/time ... Author ... Commit message ...", add a link "Compare to..."
- consider Tauri
- adopt filtering of projects in project-selector
- sorting of categories (  )
- make widgets a lib in webinput
- sort out the app config object, what entry types it includes and which should be delivered to front along with whole config object.
- finish the welcome view
- Review this statement: I used module-level repoStatus/repoActions + vue-router's route props option rather than provide/inject. This keeps every existing component untouched (they still declare and receive repoStatus/repoActions as props), so it's much lower-risk. provide/inject remains an optional later cleanup — the module singleton is exactly how Pinia-style stores work, so this is a standard pattern.
- (Task to think of, not to implement) Revision view - decide if files need to be grouped into folders
- On welcome screen, when I click some folder in files list, it is opened, but I am getting scrolled far below, so that I see terminal commands near the top of my screen, and need to scroll back up to see files.
