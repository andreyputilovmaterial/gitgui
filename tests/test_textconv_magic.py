"""Tests for the libmagic gateway (src/textconv/detect_magic.py)."""

import pytest

from src.textconv import textconv_from_data


MARKER = '###__TEXTCONV_108efe33_8af42f10_b98a_4b9b_b0b3_f66714dbf247: '


def _headers(output):
    headers = {}
    for line in output.split('\n'):
        if line.startswith(MARKER):
            value = line[len(MARKER):]
            if ': ' in value:
                key, val = value.split(': ', 1)
                headers[key] = val
            else:
                headers[value] = True
    return headers


def test_extension_and_type_headers_are_emitted():
    out = textconv_from_data(b'hello world\n', 'greeting.txt')
    headers = _headers(out)

    assert headers['extension'] == '.txt'
    assert headers['type'] == 'text'


def test_extension_header_is_empty_when_no_extension():
    out = textconv_from_data(b'hello world\n', 'README')
    headers = _headers(out)

    assert headers['extension'] == ''
    assert headers['type'] == 'text'


def test_mime_to_type_mapping():
    from src.textconv.detect_magic import mime_to_type

    assert mime_to_type('application/zip') == 'archive'
    assert mime_to_type('application/x-tar') == 'archive'
    assert mime_to_type('text/plain') == 'text'
    assert mime_to_type('image/png') == 'image'
    assert mime_to_type('application/pdf') == 'markitdown'
    assert mime_to_type('application/xml') == 'xml'
    assert mime_to_type('application/octet-stream') is None
    assert mime_to_type('') is None


def test_graceful_degradation_when_magic_unavailable(monkeypatch):
    import importlib

    detect_magic = importlib.import_module('src.textconv.detect_magic')

    # Force the lazy magic importer to report "unavailable", so the `magic:`
    # header is omitted regardless of whether libmagic happens to be present.
    monkeypatch.setattr(detect_magic, '_import_magic', lambda: None)

    out = textconv_from_data(b'hello world\n', 'greeting.txt')
    headers = _headers(out)

    assert 'magic' not in headers
    assert headers['extension'] == '.txt'
    assert headers['type'] == 'text'


def test_magic_routes_extensionless_file_when_available():
    # `magic` is importable even when its native libmagic shared library is
    # missing, but importing it then raises ImportError from the loader. Since
    # pytest >= 9.1, `importorskip` only skips on ModuleNotFoundError by
    # default, so request ImportError explicitly to keep this test skipping
    # (instead of failing) on machines without libmagic.
    magic = pytest.importorskip('magic', exc_type=ImportError)
    try:
        magic.from_buffer(b'', mime=True)
    except Exception:
        pytest.skip('libmagic is not functional in this environment')

    png = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32
    out = textconv_from_data(png, 'no_extension')
    headers = _headers(out)

    assert headers['extension'] == ''
    assert headers['magic'] == 'image/png'
    assert headers['type'] == 'image'
