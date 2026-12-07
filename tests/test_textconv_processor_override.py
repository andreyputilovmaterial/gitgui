"""Tests for the textconv processor override (src/textconv/__init__.py).

The override is the backend half of the `--processor` pipe argument that the
frontend `catFileTextconv` sends. It lets a caller force a specific processor
instead of the extension -> magic -> text/binary resolution order.
"""

from src.textconv import textconv_from_data, list_textconv_processor_types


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


def test_processor_override_forces_the_selected_processor():
    out = textconv_from_data(b'hello, text!\n', 'greeting.txt', processor_override='text')

    headers = _headers(out)
    assert headers['type'] == 'text'
    assert headers['processor'] == 'text'
    assert 'error' not in headers
    assert _body(out) == 'hello, text!\n'


def test_processor_override_can_force_binary_on_textual_content():
    out = textconv_from_data(b'hello, text!\n', 'greeting.txt', processor_override='binary')

    headers = _headers(out)
    assert headers['type'] == 'binary'
    assert headers['processor'] == 'binary'
    assert 'error' not in headers
    assert "can't be shown as text" in _body(out)


def test_processor_override_unknown_key_emits_a_readable_error():
    out = textconv_from_data(b'hello, text!\n', 'greeting.txt', processor_override='bogus')

    headers = _headers(out)
    assert 'error' in headers
    assert 'unknown processor override' in _body(out)
    assert 'bogus' in _body(out)


def test_list_textconv_processor_types_is_sorted_and_nonempty():
    types = list_textconv_processor_types()

    assert types == sorted(types)
    assert 'text' in types
    assert 'binary' in types
