"""Tests for the /componentslib/filepicker endpoint (src/frontend/endpoints_componentslib/endpoints_filepicker_path.py).

The file picker endpoint lets the frontend browse the local filesystem: it lists
a directory (folders first), describes a single file, and serves quick roots
(drives on Windows, "/" + home elsewhere). These tests exercise that contract
with a fake WebResponse and real temp directories.
"""

import json
from types import SimpleNamespace
from urllib.parse import quote

from src.frontend.endpoints_componentslib.endpoints_filepicker_path import handle_request_filepicker_endpoint


class _FakeWebResponse:
    def __init__(self, status_code=None, content_type=None, body=None, headers=None,
                 is_binary=False, is_stream=False, is_done=False, options=None):
        self.status_code = status_code
        self.content_type = content_type
        self.body = body
        self.headers = headers
        self.is_binary = is_binary
        self.is_stream = is_stream
        self.is_done = is_done
        self.options = options


def _config():
    return {'iface': {'WebResponse': _FakeWebResponse}, 'http_host': 'localhost'}


def _request(path, command='GET', client_ip='127.0.0.1'):
    return SimpleNamespace(
        path=path,
        command=command,
        client_address=(client_ip, 12345),
    )


def _path_request(path):
    return _request(f'/componentslib/filepicker?path={quote(str(path))}')


def _json(resp):
    return json.loads(resp.body)


def test_missing_path_returns_404(tmp_path):
    resp = handle_request_filepicker_endpoint(
        _path_request(tmp_path / 'no-such-path'), {}, _config()
    )
    assert resp.status_code == 404
    payload = _json(resp)
    assert payload['status'] == 'error'
    assert 'path not found' in payload['error']


def test_directory_lists_children_folders_first(tmp_path):
    (tmp_path / 'a.txt').write_text('hi')
    (tmp_path / 'sub').mkdir()
    (tmp_path / 'z.txt').write_text('hi')
    resp = handle_request_filepicker_endpoint(_path_request(tmp_path), {}, _config())
    assert resp.status_code == 200
    payload = _json(resp)
    assert payload['type'] == 'directory'
    assert [entry['name'] for entry in payload['entries']] == ['sub', 'a.txt', 'z.txt']


def test_directory_reports_parent(tmp_path):
    (tmp_path / 'sub').mkdir()
    resp = handle_request_filepicker_endpoint(
        _path_request(tmp_path / 'sub'), {}, _config()
    )
    assert resp.status_code == 200
    payload = _json(resp)
    assert payload['parent'] == str(tmp_path)


def test_file_returns_entry(tmp_path):
    (tmp_path / 'a.txt').write_text('hi')
    resp = handle_request_filepicker_endpoint(
        _path_request(tmp_path / 'a.txt'), {}, _config()
    )
    assert resp.status_code == 200
    payload = _json(resp)
    assert payload['type'] == 'file'
    assert payload['entry']['name'] == 'a.txt'
    assert payload['entry']['type'] == 'file'
    assert payload['entry']['size'] == 2


def test_quoted_path_is_stripped(tmp_path):
    (tmp_path / 'sub').mkdir()
    resp = handle_request_filepicker_endpoint(
        _path_request(f'"{tmp_path / "sub"}"'), {}, _config()
    )
    assert resp.status_code == 200
    assert _json(resp)['type'] == 'directory'


def test_relative_path_resolves_against_base(tmp_path):
    (tmp_path / 'sub').mkdir()
    resp = handle_request_filepicker_endpoint(
        _request(f'/componentslib/filepicker?path=sub&base={quote(str(tmp_path))}'),
        {},
        _config(),
    )
    assert resp.status_code == 200
    assert _json(resp)['path'] == str(tmp_path / 'sub')


def test_dotdot_resolves_to_parent_of_base(tmp_path):
    (tmp_path / 'sub').mkdir()
    base = tmp_path / 'sub'
    resp = handle_request_filepicker_endpoint(
        _request(f'/componentslib/filepicker?path=..&base={quote(str(base))}'),
        {},
        _config(),
    )
    assert resp.status_code == 200
    assert _json(resp)['path'] == str(tmp_path)


def test_dot_resolves_to_base(tmp_path):
    (tmp_path / 'sub').mkdir()
    base = tmp_path / 'sub'
    resp = handle_request_filepicker_endpoint(
        _request(f'/componentslib/filepicker?path=.&base={quote(str(base))}'),
        {},
        _config(),
    )
    assert resp.status_code == 200
    assert _json(resp)['path'] == str(base)


def test_absolute_path_ignores_base(tmp_path):
    (tmp_path / 'sub').mkdir()
    (tmp_path / 'other').mkdir()
    resp = handle_request_filepicker_endpoint(
        _request(
            f'/componentslib/filepicker?path={quote(str(tmp_path / "other"))}'
            f'&base={quote(str(tmp_path / "sub"))}'
        ),
        {},
        _config(),
    )
    assert resp.status_code == 200
    assert _json(resp)['path'] == str(tmp_path / 'other')


def test_roots_returns_entries():
    resp = handle_request_filepicker_endpoint(
        _request('/componentslib/filepicker/roots'), {}, _config()
    )
    assert resp.status_code == 200
    payload = _json(resp)
    assert isinstance(payload['entries'], list)
    assert all(entry['type'] == 'directory' for entry in payload['entries'])


def test_unsupported_method_returns_405(tmp_path):
    resp = handle_request_filepicker_endpoint(
        _request(f'/componentslib/filepicker?path={quote(str(tmp_path))}', command='POST'),
        {},
        _config(),
    )
    assert resp.status_code == 405


def test_non_loopback_client_returns_403(tmp_path):
    resp = handle_request_filepicker_endpoint(
        _request(f'/componentslib/filepicker?path={quote(str(tmp_path))}', client_ip='192.168.1.10'),
        {},
        _config(),
    )
    assert resp.status_code == 403
    payload = _json(resp)
    assert payload['status'] == 'error'
    assert 'loopback' in payload['error']
