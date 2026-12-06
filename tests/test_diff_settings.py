"""Tests for the shared diff settings (backend + frontend contract).

The diff constants live in ``src/output_postprocessors/diff/__init__.py`` as the
single source of truth. They are exposed to the frontend via
``config['settings']['diff']`` (see ``src/main_gitgui_program.py``) and will be
used by the backend diff engine, so backend and frontend stay consistent.
"""

from src.output_postprocessors.diff import (
    DIFF_SETTINGS,
    MEMORYSAVE_LINES_LIMIT,
    MEMORYSAVE_CHARS_PER_LINE_LIMIT,
    CONFIG_CONTEXT_INCLUDE_BEFOREAFTER,
    CONFIG_CONTEXT_MIN_HIDE,
)


def test_diff_settings_dict_matches_constants():
    assert DIFF_SETTINGS == {
        'memorysave_lines_limit': MEMORYSAVE_LINES_LIMIT,
        'memorysave_chars_per_line_limit': MEMORYSAVE_CHARS_PER_LINE_LIMIT,
        'context_include_beforeafter': CONFIG_CONTEXT_INCLUDE_BEFOREAFTER,
        'context_min_hide': CONFIG_CONTEXT_MIN_HIDE,
    }


def test_diff_settings_values_are_the_known_contract():
    # Pinned so a change here is intentional and keeps backend + frontend in sync.
    assert DIFF_SETTINGS['memorysave_lines_limit'] == 1000
    assert DIFF_SETTINGS['memorysave_chars_per_line_limit'] == 100
    assert DIFF_SETTINGS['context_include_beforeafter'] == 10
    assert DIFF_SETTINGS['context_min_hide'] == 10
