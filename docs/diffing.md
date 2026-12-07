# Diffing

> Canonical reference for the file-diff feature: the two-pass comparison model,
> how unchanged "context" runs are collapsed, and the design options for where
> the comparison runs. Read this before touching the diff view
> (`src/frontend/app_js/src/app/page_version_compare/`).

## Scope

Diffing shows, for a pair of texts, which lines changed and — within each line —
which words or characters changed. The two texts are produced by **textconv**
(see `docs/textconv.md`), so diffing only ever sees converted plain text, never
raw bytes. The comparison itself is currently a purely frontend computation.

> Whatever form the diff takes (frontend, worker, backend), the principles and
> the rendered result below are the contract it must keep.

## Where it is used

The key page — the "alma mater" — of diffing is **compare revisions**
(`page_version_compare`): it lists the files changed between two revisions (or
worktree/index) and renders a diff for each. But diffing is meant to be used far
more widely, across many views, so the diff view is designed to be reusable
rather than tied to that one page.

One planned example: on the **welcome** page, the list of changed files offers a
"(show changes)" action per file — currently a placeholder (a no-op link in
`apptab_welcomeview/component_list_records_from_git_status.js`) that will later
open that file's diff. The compare-revisions page is simply the first and most
prominent consumer; the same diff view will back the other entry points.

## The two-pass comparison model

The comparison is deliberately split into two passes. Pass 1 decides *where* the
file changed (line granularity); pass 2 decides *what* changed inside each
region (word/char granularity) — **including the regions pass 1 called
unchanged**.

### Pass 1 — line-level, coarse regions

1. Both texts are normalized: line endings are unified (`\r\n` / `\r` / `\n` →
   `\n`) and each side is split into lines.
2. Each line is cleaned of leading and trailing whitespace.
3. The two line lists are compared **as a sequence of lines**.

The result is a set of *changed* patches interleaved with *unchanged* runs. The
purpose of this pass is only to locate the coarse regions. Because leading and
trailing whitespace is stripped before comparing, an indentation-only change is
**invisible here** — on purpose: it must not turn a region into a "changed"
region at this stage.

### Pass 2 — word/token-level, fine-grained

1. The pass-1 result is expanded into alternating parts: **keep** (unchanged)
   and **patch** (changed).
2. **Every** part is compared again — **including the `keep` parts**. Within
   each part the left and right lines are aligned pairwise, each pair is split
   into tokens, and the two token lists are diffed again.

   The tokenizer (`splitByTokens`) splits a line into word runs (`\w+`), single
   punctuation characters (`[^\w\s]`), and whitespace runs (`\s+`) — the
   practical "word-level or char-level" granularity.

3. This re-comparison is what surfaces indentation differences: two lines that
   compared equal after pass-1 cleaning can still differ in leading whitespace,
   and only the fine-grained pass catches that.

### Result shape

Each rendered line becomes a list of pieces, each with a **role**:

- `keep` — unchanged content (present on both sides),
- `del` — removed content (left side only),
- `ins` — added content (right side only).

Each side also gets a **line status**, derived from its pieces: `ins`, `del`,
`mod` (both insertions and deletions), `keep`, or `blank` (empty).

## Blocks: "change" vs "context"

A rendered line is classified *changed* when **either** side's status is `ins`,
`del`, or `mod`; otherwise it is unchanged (`keep`/`blank`).

- A **change block** is a region where at least one side inserts, deletes, or
  modifies content.
- A **context block** is a run of unchanged lines between change blocks — or at
  the leading/trailing edge of the file.

## Collapsing context blocks

Long unchanged runs are collapsed so they don't push the actual changes off
screen. A context block longer than a threshold is rendered collapsed:

1. the first `N` lines (the prefix),
2. a clickable placeholder — `... Show <M> more lines ...`,
3. the last `N` lines (the suffix).

Clicking the placeholder **unhides** the hidden middle lines in place.

The threshold is `2 × N + MIN_HIDE`: with `N = 10`
(`settings.diff.context_include_beforeafter`) and `MIN_HIDE = 10`
(`settings.diff.context_min_hide`), a context run of more than **30** lines gets
collapsed.

## Where the comparison runs today

The diff is currently implemented **purely on the frontend**, and the comparison
runs on the browser's **main (UI) thread** — so a large file's diff blocks the
interface while it computes.

- The *data* is still produced on the backend (textconv, via the
  `cat-file | textconv` pipe); only the *comparison* is client-side.
- A memory guard (`settings.diff.memorysave_lines_limit = 1000`,
  `settings.diff.memorysave_chars_per_line_limit = 100`) defers very large inputs
  on the automatic load; an explicit user "Replay" bypasses the guard and computes
  the diff immediately (the same button that otherwise re-runs the fetch/diff).

### Possible enhancements

1. **Move computation to a worker thread** — run the two passes off the main
   thread so the UI stays responsive.
2. **Move the comparison to the backend** — see "Backend diff" below.
3. **Keep as is, or combine approaches** — e.g. compute on the backend but
   render/expand on the frontend.

Any alternative form — including a backend diff — must follow the same
principles and produce the same result shape (two-pass semantics, same context
collapsing, same piece roles / line statuses, and the content-hash tiebreaker).

## Backend diff — pros and cons

### Pros

- **Convention**: heavy computation normally lives on the backend in this app
  (the job/pipe subsystem, `docs/streaming-jobs.md`).
- **Parallelism**: a diff over many files could process each file's diff in its
  own thread/task, in parallel.
- **Later point of materialization**: results can be produced/streamed lazily
  instead of materialized up front — more efficient.

### Cons

- **Unnecessary**: the diff already works; a backend re-implementation is added
  complexity with no user-visible win yet.
- **No clear shape for two inputs** (now resolved at the infrastructure level):
  backend jobs were arranged as a **pipe** — a linear, single-input sequence
  (`producer | consumer | …`) that guarantees "streamed" processing, while a
  diff is inherently **two-input** (left and right). A new **multi-input
  pure-Python function** job kind now provides the shape
  (`fn(stdin_streams, stdout, stderr, *args)`, the shared
  `output_postprocessors` registry, and `POST /command/join`); a minimal
  `diff` participant exercises it. The *real* backend diff (engine, tokenized
  output, memory policy) is still a separate task.
- **Harder to tweak**: the same later point of materialization that makes it
  efficient also makes it harder to re-run or re-do a step (e.g. re-converting
  with a different textconv processor). Not impossible, but harder.

> The later point of materialization is a pro *and* a con at the same time:
> more efficient, but harder to tweak.

## Invariants across implementations

Whatever form the diff takes, it must keep:

1. the two-pass model (coarse line-level regions, then fine-grained
   word/token-level over *every* region, including unchanged ones);
2. the change/context block distinction and the context collapsing UX;
3. the result shape (pieces with `keep`/`del`/`ins` roles, per-side line
   statuses);
4. the content-hash tiebreaker: when two files convert to identical text but
   their source bytes differ, a synthetic "Content hash" line is shown (see
   `docs/textconv.md` and `diff_content_hash.js`).

## Where it lives in code

- `src/frontend/app_js/src/app/page_version_compare/index.js` — the
  compare-revisions page; runs `git diff --raw -z --stat --no-abbrev -M` to
  enumerate changed files and parses it (`parse_diff_outputs.js`).
- `src/frontend/app_js/src/app/page_version_compare/component_record.js` — one
  record per changed file; fetches each side's textconv output
  (`catFileTextconv`).
- `src/frontend/app_js/src/app/page_version_compare/diffview.js` — the actual
  two-pass diff: `prepareDiffs` (line diff → `diffAllParts` → per-line
  `splitByTokens` + diff → `identifyLineStatus` → context collapsing), plus the
  `memorysave` gate and the copy handler.
- `src/frontend/app_js/src/app/page_version_compare/diff_content_hash.js` — the
  content-hash tiebreaker line.
- `src/frontend/app_js/src/common_app_features/util_diff/index.js` — exposes
  `repoActions.diff` (myers-diff's `diff`).
- `src/frontend/app_js/src/lib/myers-diff/` — vendored Myers O(ND) diff library
  (submodule).

Diff settings live in the backend config under `settings.diff`
(`src/output_postprocessors/diff/__init__.py` is the single source of truth,
exposed to the frontend via `config['settings']['diff']`): `memorysave_lines_limit`
= 1000, `memorysave_chars_per_line_limit` = 100,
`context_include_beforeafter` = 10, `context_min_hide` = 10. The frontend
`diffview.js` reads them from `repoStatus.config.settings.diff` (with matching
local fallbacks until the config arrives).
