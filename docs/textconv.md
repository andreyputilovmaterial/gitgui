# Textconv

> Canonical reference for the textconv subsystem: `src/textconv/`,
> `src/main_textconv_program.py`, `src/output_postprocessors/textconv/`, the
> `/textconv` HTTP endpoint, and the frontend
> `src/frontend/app_js/src/textconv_backend/`. Read this before touching any
> code that produces, parses, or consumes textconv output.

## What textconv is

Textconv turns arbitrary file bytes (a git blob, a worktree file, or raw bytes
posted to `/textconv`) into **plain text** so it can be shown and diffed. The
output is plain text only — but it is *prefixed* by a few **header lines**
carrying metadata. Header lines are ordinary text lines; the only thing that
marks them as headers is an intentionally ugly, unlikely-to-appear-in-a-real-file
prefix.

## Output shape

A textconv response is, in order:

1. one or more header lines (one per line; the frontend parser also tolerates
   zero),
2. the converted content, starting immediately after the final header line's
   newline.

There is no blank line between the headers and the content.

```text
###__TEXTCONV_…: extension: .txt
###__TEXTCONV_…: magic: text/plain
###__TEXTCONV_…: type: text
###__TEXTCONV_…: bytes_consumed: 12
###__TEXTCONV_…: hash: a948904f2f0f479b8f8197694b30184b0d2ed1c1cd2a1ec0fb85d299a192a447
hello world
```

## The header line format

`make_header(s)` in `src/textconv/helper_functions.py` wraps each header value:

```text
###__TEXTCONV_108efe33_8af42f10_b98a_4b9b_b0b3_f66714dbf247: <value>
```

- The marker is `###__TEXTCONV_108efe33_8af42f10_b98a_4b9b_b0b3_f66714dbf247: `
  (note the trailing space). It is hardcoded in **two** places — the backend
  `make_header` and the frontend `parse_headers.js` `marker` constant — and is
  deliberately ugly so a real file essentially never starts with it (see
  "The hardcoded prefix" below).
- `make_header(s, newline=False, safe=True)` requires the value to be printable
  ASCII (`[\x20-\x7E]`), with no control characters and no newlines; it raises a
  `ValueError` otherwise. In current call sites `newline` is always left `False`
  and the line break is supplied by `print(..., end='\n')`.

## Which headers are emitted

All headers are produced in `src/textconv/__init__.py`, `textconv_from_stream()`:

| Header | Value | Emitted by |
| --- | --- | --- |
| `extension` | The filename suffix (`Path(filename).suffix`, e.g. `.txt`; empty when there is none) | `textconv_from_stream`, before the processor runs |
| `magic` | The MIME type recognized by libmagic (omitted when `python-magic`/libmagic is unavailable) | `textconv_from_stream`, before the processor runs |
| `type` | The resolved processor key (`text`, `binary`, `image`, `archive`, `mdd`, `xml`, `markitdown`, …) | `textconv_from_stream`, inside the `with` block, before the processor runs |
| `bytes_consumed` | `int` — total bytes of the source stream (used by the frontend as the file size) | `StreamingProxy._finalize_headers` (called from `textconv_from_stream`'s `finally`) |
| `hash` | SHA-256 hex digest of the source bytes | `StreamingProxy._finalize_headers` (called from `textconv_from_stream`'s `finally`) |
| `error` | bare word (no value) — a failure flag | `textconv_from_stream`, in the `except` branch |

`type` is resolved in order: the filename extension against the `matches`
table in `src/textconv/processors/__init__.py`; then the libmagic MIME type
mapped to a processor key (see `src/textconv/detect_magic.py`); and finally the
`detect_text_or_binary` heuristic (the last-resort `text`/`binary` fallback in
`src/textconv/detect_text_binary/`).

`error` is emitted only on an exception. `bytes_consumed` and `hash` are
emitted in a `finally`, so they are always present — even when the processor
raises or the initial sample read fails. On failure the header block is
`type` (when reached), `error`, `bytes_consumed`, `hash`, followed by the
exception message as content.

## Magic gateway

Every input passes through a libmagic gateway before a processor is chosen.
`src/textconv/detect_magic.py` runs `magic.from_buffer(sample, mime=True)` on the
already-pre-read sample (the `StreamingProxy` 5 MB prefix); the resulting MIME
type is emitted as the `magic:` header and used as a secondary signal in `type:`
resolution.

`python-magic` is a core runtime dependency (root `requirements.txt`), not an
optional per-processor extra, because it runs on every input. It is still
imported behind a guard: `python-magic` wraps the native libmagic shared
library, which may be absent (Windows without `python-magic-bin`, macOS/Linux
without libmagic). When it is unavailable the `magic:` header is omitted and
detection falls back to extension + the text/binary heuristic — textconv never
fails because of it.

## The `hash` header and its purpose

The `hash` header is the SHA-256 hex digest of the source bytes.

Its purpose: textconv maps *binary* content to text, so two byte-wise different
files can convert to the same text. Embedding a content hash means a diff of the
textconv output still shows inequality even when the human-readable text is
identical.

## How the hash is computed — `StreamingProxy`

`StreamingProxy` (same file) wraps the input stream and computes the hash and
byte count **for the whole stream**, independently of how much the processor
reads:

- `__enter__` pre-reads a bounded sample (`SAMPLE_SIZE_BYTES` = 5 MB in
  `src/textconv/config.py`) for type detection, then ingests (hashes + counts)
  it once; `read()` replays the sample and ingests fresh bytes as they are
  returned.
- `_finalize_headers()` (invoked from `textconv_from_stream`'s `finally`)
  drains the remainder of the source stream and then writes `bytes_consumed`
  and `hash`. Hashing stops at `MAX_FILE_SIZE_LIMIT_BYTES` (64 MB); the rest is
  still drained (and counted) so a pipe producer is never left blocked.

Consequence: the hash is the SHA-256 of the full source content for files
within the display limit, and `bytes_consumed` is the full byte count — even for
processors that never call `read()`.

## Frontend contract

- `src/frontend/app_js/src/textconv_backend/parse_headers.js` splits the response
  on `\r?\n`, collects the consecutive marker-prefixed lines from the start into
  `headers`, and returns `{ headers, headersRecognized, text }`.
  - `headersRecognized` maps `key: value` headers (`type`, `bytes_consumed`,
    `hash`) to their value, and bare-word headers (`error`) to `true`.
  - `text` is everything after the header block — the converted content.
- `src/frontend/app_js/src/textconv_backend/index.js` POSTs the file bytes to
  `/textconv?filepath=…` and runs `parseHeaders` on the response.

## Entry points / wiring

1. **Standalone git-driver shape** — `python -m src.launcher --program textconv <file>`
   → `src/main_textconv_program.py` (one positional path arg; opens the file in
   binary and prints the textconv output). This matches the classic
   `diff.<driver>.textconv` interface, though the app does not currently register
   a git diff driver for it.
2. **Pipe postprocessor** — `src/output_postprocessors/textconv/__init__.py`
   (`make_textconv_output_processor(config)`, registered as `textconv`) runs as
   the consumer of `git cat-file blob <oid> | textconv --filename <name>` via the
   frontend `catFileTextconv` (`src/frontend/app_js/src/common_app_features/git_cat_file/index.js`).
3. **HTTP endpoint** — `POST /textconv?filepath=…` (body = file bytes) handled by
   `src/frontend/endpoints_textconv_path.py`.

## Archive processor

`src/textconv/processors/archive/` converts an archive into a **listing**: one
line per file, `path  <sha256>`, sorted by path for a stable diff. The hash is
the SHA-256 of the member's decompressed content (so it matches the project-wide
"file hash" convention), and directory entries are omitted (they have no content
to hash).

Formats are detected by content magic, not just the filename:

- **zip** — stdlib `zipfile`.
- **7z** — `py7zr` (optional dependency, see `archive/requirements.txt`). If a
  7z file is encountered without `py7zr` installed, the processor raises a
  readable error instead of silently misreading it.
- **tar** — stdlib `tarfile`, which also covers `tar.gz`/`tar.bz2`/`tar.xz` and
  their short aliases.
- **gzip / bzip2 / xz single files** — stdlib `gzip`/`bz2`/`lzma`; the listing
  has one entry whose path is the archive name with its compression suffix
  stripped.
- **RAR** — rejected with a readable error (proprietary format; not an
  open-source archive).

Unrecognized bytes fail early with a readable error; the normal `type`/`hash`/
`bytes_consumed` headers still wrap the listing as for any other processor.

## Encoding preference: UTF-8 over ANSI

Text files carry no encoding marker, so an ANSI code page is never more correct
than UTF-8 for content whose bytes happen to be ambiguous — at best it is a guess
that happens to render some localized text. Textconv therefore prefers **UTF-8**
for text content, and treats textconv as read-only: the worst case is a byte being
shown as a replacement character, never corruption of the underlying file.

- The `text` processor (`src/textconv/processors/text/__init__.py`) decodes with
  UTF-8 (honoring a BOM) using `errors='replace'`.
- The `markitdown` processor (`src/textconv/processors/markitdown/__init__.py`)
  passes `charset='utf-8'` to MarkItDown's `StreamInfo`, overriding
  `charset_normalizer`'s ANSI misdetection (which could render "…" as "â€¦").
  Genuine ANSI text still decodes: MarkItDown tries the UTF-8 guess first, and on
  a strict-decode failure falls back to its own charset detection. Binary formats
  MarkItDown also handles (docx/xlsx/pdf/…) never read `charset`, so they are
  unaffected.

## The hardcoded prefix (design note)

The marker string is duplicated verbatim in `src/textconv/__init__.py` and
`src/frontend/app_js/src/textconv_backend/parse_headers.js`. It is hardcoded on
purpose, not a constant pulled from a shared module:

- It must be a single, self-contained line so the backend and the frontend parser
  can agree on it without importing each other (they live on opposite sides of
  the HTTP boundary).
- It must be unique enough to never collide with a real file's first line. That
  requirement forces it to be ugly — a natural-looking prefix would show up in a
  real file and be misparsed as a header.
- It is not expected to change. If it ever must, it is a coordinated global
  replace across both sides.

## Guarantees

- `hash:` is always emitted — on normal completion, on a processor error, and
  even on an early sample-read failure (in the last case it is the empty-input
  hash).
- `hash:` is the SHA-256 of the full source bytes for files within the 64 MB
  display limit, regardless of how much the processor reads.
- `bytes_consumed:` is the full source byte count (used by the frontend as the
  file size).
- The frontend diff view treats a differing `hash:` as a difference: when two
  files convert to identical text but their hashes differ, a synthetic
  "Content hash" line is shown so the diff still renders a change.

## Resolved gaps (2026-11-13)

The three gaps documented during the original audit are now fixed:

1. Non-consuming processors (`binary`, `image`, `archive`, `spss`, `csv`, `mdd`
   without `win32com`) previously produced a constant empty-input hash; the
   proxy now drains the stream, so the hash is the full content hash.
2. An early sample-read failure previously skipped the `hash:` header; headers
   are now finalized in a `finally`, so `hash:` is always present.
3. The frontend diff previously ignored the hash; it now injects a "Content
   hash" line when hashes differ but text is identical (see
   `page_version_compare/diff_content_hash.js`).

## Future direction (not yet implemented)

The current processor selection is a `matches` extension table + a `processors`
dict keyed by type. The intended end-state is a registry where each registered
processor supplies its own predicate `matches(extension, magic_mime) -> bool`,
called in order, so the extension and libmagic signals become first-class inputs
to a per-processor decision rather than a central table. Deferred deliberately:
the magic gateway above delivers the header + fallback routing without that
larger refactor.
