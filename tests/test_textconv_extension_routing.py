"""Tests for extension-based textconv routing.

`resolve_type` picks a processor key in order: filename extension (the `matches`
table in `src/textconv/processors/__init__.py`) -> libmagic MIME -> text/binary
heuristic. These tests pin the extension table so the common office formats
route to `markitdown` by extension alone, even where libmagic is unavailable
(e.g. Windows, where `python-magic` is deliberately disabled) and the
text/binary heuristic would otherwise report a ZIP container as "binary".
"""

from src.textconv import resolve_type, textconv_from_data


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


def test_office_extensions_route_to_markitdown():
    # magic_mime=None and an empty sample exercise the extension table alone;
    # the table must win before the text/binary heuristic is ever reached.
    for ext in (
        '.docx', '.doc',
        '.pptx', '.ppt',
        '.xlsx', '.xls', '.xlsm', '.xlsb',
        '.pdf', '.md',
    ):
        assert resolve_type(ext, None, b'') == 'markitdown', ext


def test_docx_routes_to_markitdown_not_binary_end_to_end():
    # A minimal OOXML/ZIP-shaped payload: the text/binary heuristic would call
    # this "binary" (it starts with the ZIP magic and contains NUL bytes), but
    # the .docx extension must win before the heuristic runs.
    payload = b'PK\x03\x04' + b'\x00' * 64
    out = textconv_from_data(payload, 'report.docx')

    headers = _headers(out)
    assert headers['extension'] == '.docx'
    assert headers['type'] == 'markitdown'
