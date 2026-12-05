"""libmagic file-type detection for the textconv gateway.

This is a *core* step that runs on every input before the processor is chosen,
so `python-magic` is a runtime dependency (root `requirements.txt`), not an
optional per-processor extra. The import is still guarded because `python-magic`
is a thin wrapper over the native libmagic shared library, which may be missing
on some machines (notably Windows without `python-magic-bin`, or macOS/Linux
without libmagic). When it is unavailable, the gateway simply omits the
`magic:` header and detection falls back to extension + text/binary heuristics.
"""

magic_module = None
magic_import_success = False
magic_import_error = None

try:
    import magic as magic_module
    magic_import_success = True
except ImportError as e:
    magic_import_error = e
    magic_import_success = False


# Maps libmagic MIME types to textconv processor type keys. Only the broad,
# stable families are covered here; anything unrecognized returns None and the
# caller falls back to the text/binary heuristic.
_MIME_TO_TYPE = {
    # archives
    'application/zip': 'archive',
    'application/x-7z-compressed': 'archive',
    'application/x-tar': 'archive',
    'application/gzip': 'archive',
    'application/x-bzip2': 'archive',
    'application/x-xz': 'archive',
    # office / documents (markitdown)
    'application/pdf': 'markitdown',
    'application/msword': 'markitdown',
    'application/vnd.ms-excel': 'markitdown',
    'application/vnd.ms-powerpoint': 'markitdown',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'markitdown',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'markitdown',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'markitdown',
    # xml
    'application/xml': 'xml',
    'text/xml': 'xml',
}


def describe(sample):
    """Return the MIME type recognized from the sample, or None.

    `sample` is the already-pre-read prefix of the input (the whole
    `StreamingProxy` sample). Passing the full sample is fine: libmagic only
    inspects the leading bytes and stops as soon as it has identified the file.
    """
    if not magic_import_success:
        return None
    try:
        mime = magic_module.from_buffer(sample, mime=True)
    except Exception:
        return None
    if not mime:
        return None
    return str(mime).strip()


def mime_to_type(mime):
    """Map a MIME type to a textconv processor type key, or None."""
    if not mime:
        return None
    mime = mime.strip().lower()
    if mime in _MIME_TO_TYPE:
        return _MIME_TO_TYPE[mime]
    top = mime.split('/', 1)[0]
    if top == 'text':
        return 'text'
    if top == 'image':
        return 'image'
    return None
