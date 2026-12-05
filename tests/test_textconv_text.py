"""Tests for the text textconv processor (src/textconv/processors/text/)."""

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


def test_text_file_decodes_to_its_content():
    out = textconv_from_data(b'hello, textconv!\nline two\n', 'greeting.txt')

    assert _headers(out)['type'] == 'text'
    assert 'error' not in _headers(out)
    assert _body(out) == 'hello, textconv!\nline two\n'


def test_empty_text_file_decodes_to_empty_string():
    out = textconv_from_data(b'', 'src/__init__.py')

    assert _headers(out)['type'] == 'text'
    assert 'error' not in _headers(out)
    assert _body(out) == ''
