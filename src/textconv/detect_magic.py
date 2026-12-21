"""libmagic file-type detection for the textconv gateway.

`python-magic` is a thin ctypes wrapper over the native libmagic shared
library, which may be missing (macOS/Linux) or unreliable (Windows). It is
used only as an *optional enhancement* to route a file to the right textconv
processor; when it is unavailable the gateway omits the `magic:` header and
detection falls back to the filename-extension table and the text/binary
heuristic.

The import is deliberately deferred to the first `describe()` call (not done at
module import) and skipped entirely on Windows. Reason: `python-magic` calls
into libmagic at import time (module-level `mime_magic = Magic(_open(...))` in
`magic/compat.py`), and on Windows its loader scans PATH for *any*
`magic1.dll`/`libmagic-1.dll`/`libmagic.dll`; it can pick up an incompatible
library that hangs (spins a CPU core) inside the native `magic_open` call
instead of raising `ImportError`. That hang cannot be caught by try/except, so
we must not import it eagerly — and on Windows we must not import it at all.
"""

import sys


# Platforms where python-magic's libmagic discovery is unreliable: its loader
# probes PATH for any `magic*.dll` and can load an incompatible one that hangs
# inside the native `magic_open` call (issue #88). The extension table already
# covers the common office/archive/xml/image cases there.
_MAGIC_UNAVAILABLE_PLATFORMS = ('win32', 'cygwin')

_magic_module = None
_magic_import_success = None  # None = not attempted yet; True/False after that
_magic_import_error = None


def _import_magic():
    """Import python-magic once, guarding every failure mode.

    Returns the `magic` module on success, else None. The import is lazy (first
    `describe()` call) and skipped on unreliable platforms, so a missing or
    broken libmagic degrades to "no magic header" instead of hanging startup.
    """
    global _magic_module, _magic_import_success, _magic_import_error
    if _magic_import_success is not None:
        return _magic_module

    if sys.platform in _MAGIC_UNAVAILABLE_PLATFORMS:
        _magic_import_success = False
        _magic_import_error = (
            f'python-magic disabled on {sys.platform}: libmagic discovery is '
            'unreliable there and can hang'
        )
        _magic_module = None
        return None

    try:
        import magic as _magic_module
        _magic_import_success = True
    except Exception as e:
        _magic_module = None
        _magic_import_success = False
        _magic_import_error = e
    return _magic_module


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
    magic = _import_magic()
    if magic is None:
        return None
    try:
        mime = magic.from_buffer(sample, mime=True)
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
