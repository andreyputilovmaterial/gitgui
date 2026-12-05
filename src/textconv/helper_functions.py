import re


def make_header(s, newline=False, safe=True):
    if not isinstance(s, str):
        raise ValueError(f'TEXTCONV: add headers: header must be a string with printable ascii without control characters and without newlines: {repr(s)}')
    if safe:
        if not re.match(r'^[\x20-\x7E]*$', s):
            raise ValueError(f'TEXTCONV: add headers: header must be a string with printable ascii without control characters and without newlines: {repr(s)}')
        if '\n' in s or '\r' in s:
            raise ValueError(f'TEXTCONV: add headers: header must be a string with printable ascii without control characters and without newlines: {repr(s)}')
    br = '\n' if newline else ''
    return f'###__TEXTCONV_108efe33_8af42f10_b98a_4b9b_b0b3_f66714dbf247: {s}{br}'


def clean_filename_from_hash(filename):
    matches = re.match(r'^\s*?(\w+?):(.*)$', filename)
    if matches:
        return matches[2]
    else:
        return filename
