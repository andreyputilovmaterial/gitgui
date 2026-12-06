"""Shared pytest setup for the backend job/pipe tests.

Starts exactly ONE ``cli_proxy_caller`` worker thread for the whole test session.
The worker drains ``context.job_message_queue`` and runs the job handlers, so any
test that starts jobs through ``initiate_command`` / ``initiate_from_function`` /
``initiate_from_multiinput_function`` needs it. Keeping a single worker (rather
than one per test file) preserves the single-worker FIFO ordering some tests rely
on (e.g. terminate-then-gc in ``test_cli_proxy_caller_stdin.py``).
"""

import pytest

from src.cli_proxy_caller import initiate_worker_loop


@pytest.fixture(scope="session", autouse=True)
def _start_worker():
    initiate_worker_loop(None)
    yield
