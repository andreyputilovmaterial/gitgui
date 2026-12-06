
import difflib
from typing import BinaryIO, Iterable


# Diff settings shared by the backend diff engine and the frontend diff view.
# These are the single source of truth; they are exposed to the frontend via
# config['settings']['diff'] (see src/main_gitgui_program.py) so both
# implementations stay consistent.
MEMORYSAVE_LINES_LIMIT = 1000
MEMORYSAVE_CHARS_PER_LINE_LIMIT = 100
CONFIG_CONTEXT_INCLUDE_BEFOREAFTER = 10
CONFIG_CONTEXT_MIN_HIDE = 10


DIFF_SETTINGS = {
    'memorysave_lines_limit': MEMORYSAVE_LINES_LIMIT,
    'memorysave_chars_per_line_limit': MEMORYSAVE_CHARS_PER_LINE_LIMIT,
    'context_include_beforeafter': CONFIG_CONTEXT_INCLUDE_BEFOREAFTER,
    'context_min_hide': CONFIG_CONTEXT_MIN_HIDE,
}


class DiffUsageError(ValueError):
    pass


def diff_output_processor(stdin_streams: Iterable[BinaryIO], stdout_stream, stderr_stream, *args) -> None:
    """Minimal multi-input diff participant (exercises the two-stream contract).

    This is NOT the real backend diff. It is a placeholder that validates the
    new multi-input pipe participant type end-to-end: it requires exactly two
    input streams, reads both fully, and emits a `difflib` unified diff. The
    real line-by-line backend diff (engine, tokenized output, tie-breakers,
    streaming/memory policy) is a separate task. ``args`` is intentionally
    unused for now.
    """

    streams = list(stdin_streams)
    if len(streams) != 2:
        raise DiffUsageError(f'diff: exactly two input streams are required, got {len(streams)}')

    left = streams[0].read()
    right = streams[1].read()

    if isinstance(left, bytes):
        left = left.decode('utf-8', errors='replace')
    if isinstance(right, bytes):
        right = right.decode('utf-8', errors='replace')

    left_lines = left.splitlines(keepends=True)
    right_lines = right.splitlines(keepends=True)

    diff_text = ''.join(difflib.unified_diff(left_lines, right_lines, fromfile='left', tofile='right'))
    stdout_stream.write(diff_text)
