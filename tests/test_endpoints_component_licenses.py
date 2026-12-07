"""Tests for the license-files build step and the /component-licenses endpoint.

- ``build_templates.call_bundle_license_files_program`` turns the registry JSON
  + on-disk license files into a generated module whose entries expose a lazy
  ``get_payload()``.
- ``src/frontend/endpoints_component_licenses_path`` serves those payloads.
"""

import io
import json
from types import SimpleNamespace

from build_templates import call_bundle_license_files_program
from src.frontend.endpoints_component_licenses_path import handle_request_component_licenses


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


def _request(path, command='GET'):
    return SimpleNamespace(path=path, command=command)


def _app_data(files):
    return {
        'iface': {
            'WebResponse': _FakeWebResponse,
            'get_software_licenses': lambda: files,
        },
    }


def test_endpoint_serves_license(tmp_path):
    lic = tmp_path / 'LICENSE'
    lic.write_text('The MIT License (MIT)\n', encoding='utf-8')
    files = [{
        'path': str(lic),
        'url': '/component-licenses/x/LICENSE',
        'get_payload': lambda: lic.read_text(encoding='utf-8'),
    }]

    r = handle_request_component_licenses(_request('/component-licenses/x/LICENSE'), {}, _app_data(files))
    assert r.status_code == 200
    assert r.content_type == 'text/plain'
    assert r.body.startswith('The MIT License (MIT)')


def test_endpoint_unknown_and_wrong_method(tmp_path):
    app_data = _app_data([])

    r = handle_request_component_licenses(_request('/component-licenses/nope/LICENSE'), {}, app_data)
    assert r.status_code == 404

    r = handle_request_component_licenses(_request('/component-licenses/x/LICENSE', 'POST'), {}, app_data)
    assert r.status_code == 405


def test_bundle_license_files_program_generates_module(tmp_path, monkeypatch):
    lic = tmp_path / 'LICENSE'
    lic.write_text('The MIT License (MIT)\nCopyright \u00a9 2026\n', encoding='utf-8')
    payload = {
        'components': [
            {'id': 'x', 'license_local': str(lic), 'license_url': '/component-licenses/x/LICENSE'},
        ],
    }
    in_bytes = json.dumps(payload).encode('utf-8')
    monkeypatch.setattr('sys.stdin', SimpleNamespace(buffer=io.BytesIO(in_bytes)))
    out = io.BytesIO()
    monkeypatch.setattr('sys.stdout', SimpleNamespace(buffer=out))

    call_bundle_license_files_program(['--varname', '_TEST_FILES'])

    src = out.getvalue().decode('utf-8')
    namespace = {}
    exec(src, namespace)
    files = namespace['_TEST_FILES']
    assert len(files) == 1
    assert files[0]['path'] == str(lic)
    assert files[0]['url'] == '/component-licenses/x/LICENSE'
    assert files[0]['get_payload']() == 'The MIT License (MIT)\nCopyright \u00a9 2026\n'
