"""Tests for the markitdown textconv processor (src/textconv/processors/markitdown/).

MarkItDown is an optional runtime dependency, so the whole module skips when it is
not importable (same pattern as the archive processor's py7zr test).
"""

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


def _body(output):
    lines = output.split('\n')
    return '\n'.join(line for line in lines if not line.startswith(MARKER))


def test_markdown_file_prefers_utf8_over_ansi(monkeypatch):
    pytest.importorskip('markitdown')
    import charset_normalizer

    # Force MarkItDown's charset detector to report an ANSI code page. This is
    # the exact failure mode behind "…" being rendered as "â€¦": a valid UTF-8
    # file misdetected as cp1250/cp1252. Textconv must prefer UTF-8 for text
    # files and ignore that detection, so the UTF-8 bytes still round-trip.
    class _FakeBest:
        encoding = 'cp1250'

    class _FakeResult:
        @staticmethod
        def best():
            return _FakeBest()

    monkeypatch.setattr(
        charset_normalizer, 'from_bytes', lambda *args, **kwargs: _FakeResult()
    )

    text = (
        '# Heading\n'
        '\n'
        'Some café and naïve text with an ellipsis … and an arrow → here.\n'
    )
    out = textconv_from_data(text.encode('utf-8'), 'notes.md')

    headers = _headers(out)
    body = _body(out)

    assert headers['type'] == 'markitdown'
    assert 'error' not in headers
    assert 'café' in body
    assert '…' in body
    assert '→' in body
    # The mojibake these bytes produce when decoded as ANSI must be absent.
    assert 'â€¦' not in body
    assert 'â†’' not in body
    assert 'cafÃ©' not in body
