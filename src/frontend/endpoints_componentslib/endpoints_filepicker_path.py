
import json
import os
import string
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

from ..common_functions import JSONEncoder
from .security_accessing_filesystem import assess_request_security


def _resolve_path(raw_path, base=None):
    """Normalize a user-supplied path into an absolute ``Path``.

    Handles the common pasted-path cases:
      * empty/None  -> ``base`` when given, else the user's home directory
      * a matching pair of surrounding single/double quotes (Windows
        "copy as path" produces ``"C:\\Users\\..."``)
      * ``~`` / ``~user`` home expansion
      * relative paths are resolved against ``base`` (the folder currently
        shown in the picker) when given, else against the process working
        directory -- matching ``Path(base) / entered`` semantics
    """
    raw_path = (raw_path or '').strip()
    if isinstance(base, str):
        base = base.strip() or None

    if not raw_path:
        if base:
            return Path(base).resolve()
        return Path.home().resolve()

    if len(raw_path) >= 2 and raw_path[0] == raw_path[-1] and raw_path[0] in ('"', "'"):
        raw_path = raw_path[1:-1].strip()

    raw_path = os.path.expanduser(raw_path)
    path = Path(raw_path)
    if not path.is_absolute():
        if base:
            path = Path(base) / path
        path = path.resolve()
    return path


def _kind(path):
    try:
        if path.is_file():
            return 'file'
        if path.is_dir():
            return 'directory'
    except OSError:
        pass
    return 'other'


def _timestamp(ts):
    if ts is None:
        return None
    try:
        return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()
    except (OSError, ValueError, OverflowError):
        return None


def _describe(path):
    kind = _kind(path)
    info = {
        'name': path.name,
        'full_path': str(path),
        'type': kind,
        'size': None,
        'modified_at': None,
    }
    try:
        stat = path.stat()
    except OSError:
        return info
    if kind == 'file':
        info['size'] = stat.st_size
    info['modified_at'] = _timestamp(stat.st_mtime)
    return info


def _list_directory(path):
    entries = []
    for child in path.iterdir():
        try:
            entries.append(_describe(child))
        except OSError:
            # An unreadable child should not fail the whole listing.
            continue

    def sort_key(entry):
        type_rank = 0 if entry['type'] == 'directory' else 1
        return (type_rank, entry['name'].lower(), entry['name'])

    entries.sort(key=sort_key)
    return entries


def _windows_drives():
    if hasattr(os, 'listdrives'):
        try:
            return list(os.listdrives())
        except OSError:
            pass
    # Fallback for Pythons without os.listdrives (3.12+).
    return [
        f'{letter}:\\'
        for letter in string.ascii_uppercase
        if os.path.exists(f'{letter}:\\')
    ]


def _list_roots():
    if os.name == 'nt':
        return [
            {'name': drive, 'full_path': drive, 'type': 'directory'}
            for drive in _windows_drives()
        ]
    home = Path.home().resolve()
    return [
        {'name': '/', 'full_path': '/', 'type': 'directory'},
        {'name': home.name or str(home), 'full_path': str(home), 'type': 'directory'},
    ]


def handle_request_filepicker_endpoint(net_request_handler, event_data: dict, app_data: dict):
    WebResponse = app_data.get('iface').get('WebResponse')

    def respond_json(status_code, payload):
        return WebResponse(
            status_code=status_code,
            content_type='application/json',
            body=json.dumps(payload, cls=JSONEncoder),
            headers=[],
            is_binary=False,
        )

    # Security gate: this endpoint exposes the real filesystem (and allows
    # browsing outside the working tree), so refuse before any work unless the
    # request passes the current assessment. See
    # src/frontend/endpoints_componentslib/security_accessing_filesystem.py.
    assessment = assess_request_security(net_request_handler, net_request_handler.path, app_data)
    if not assessment.allowed:
        return respond_json(
            403,
            {'status': 'error', 'error': assessment.reason},
        )

    path_with_query = net_request_handler.path
    path_parsed = urlparse(path_with_query).path
    segments = [unquote(p) for p in path_parsed.split('/')]
    # segments == ['', 'componentslib', 'filepicker', ...]
    rest = segments[3:]
    method = net_request_handler.command

    if method != 'GET':
        return respond_json(
            405,
            {'status': 'error', 'error': f'http method not supported: {method}'},
        )

    if rest and rest[0] == 'roots':
        return respond_json(200, {'entries': _list_roots()})

    params = parse_qs(urlparse(path_with_query).query)
    params_flattened = {key: values[-1] for key, values in params.items()}
    path = _resolve_path(
        params_flattened.get('path', ''),
        params_flattened.get('base', ''),
    )

    if not path.exists():
        return respond_json(
            404,
            {'status': 'error', 'error': f'path not found: {path}'},
        )

    kind = _kind(path)
    if kind == 'directory':
        try:
            entries = _list_directory(path)
        except PermissionError:
            return respond_json(
                403,
                {'status': 'error', 'error': f'permission denied: {path}'},
            )
        except OSError as e:
            return respond_json(
                500,
                {'status': 'error', 'error': f'cannot list directory: {e}'},
            )
        parent = path.parent if path.parent != path else None
        return respond_json(200, {
            'path': str(path),
            'type': 'directory',
            'parent': str(parent) if parent is not None else None,
            'entries': entries,
        })

    return respond_json(200, {
        'path': str(path),
        'type': kind,
        'parent': str(path.parent),
        'entry': _describe(path),
    })
