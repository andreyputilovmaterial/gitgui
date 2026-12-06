"""Tests for the multi-input pipe participant type in src/cli_proxy_caller.

These exercise the new "multi_input_function" job kind end-to-end: several
producer jobs feed their stdout streams into one pure-Python participant whose
contract is ``fn(stdin_streams, stdout, stderr, *args)`` (``stdin_streams`` is a
list of file objects). The minimal ``diff`` postprocessor is the only consumer
so far and requires exactly two streams.
"""

import time

import pytest

from src.cli_proxy_caller.common_context import context
from src.cli_proxy_caller import (
    initiate_command,
    initiate_from_multiinput_function,
    get_job_stdout_reader,
)
from src.output_postprocessors.diff import diff_output_processor


class _HTTP404(Exception):
    pass


def _config():
    return {"iface": {"HTTP404": _HTTP404}}


@pytest.fixture(autouse=True)
def _isolate_jobs():
    context.jobs.clear()
    yield
    context.jobs.clear()


def _wait_until(fn, timeout=10, interval=0.02):
    deadline = time.time() + timeout
    while time.time() < deadline:
        value = fn()
        if value:
            return value
        time.sleep(interval)
    raise AssertionError("condition not met within timeout")


def _start_producer(data: bytes) -> str:
    """Start a tiny interactive binary job that writes `data` to stdout and exits."""
    script = "import sys; sys.stdout.buffer.write(%r); sys.stdout.flush()" % data
    job = initiate_command(
        ["python3", "-u", "-c", script],
        _config(),
        is_binary=True,
        is_interactive=True,
    )
    job_id = job["job_id"]
    _wait_until(lambda: context.jobs[job_id].status == "running")
    return job_id


def _producer_stream(job_id):
    reader = get_job_stdout_reader(job_id, _config())
    return reader()


def _drain(job_id):
    _wait_until(lambda: context.jobs[job_id].status == "done")
    reader = get_job_stdout_reader(job_id, _config())
    return reader().read()


def test_diff_two_streams_produces_unified_diff():
    left_id = _start_producer(b"a\nb\nc\n")
    right_id = _start_producer(b"a\nB\nc\n")

    diff_job = initiate_from_multiinput_function(
        diff_output_processor,
        [],
        [_producer_stream(left_id), _producer_stream(right_id)],
        _config(),
    )
    diff_id = diff_job["job_id"]

    output = _drain(diff_id)

    lines = output.splitlines()
    assert lines[0] == "--- left"
    assert lines[1] == "+++ right"
    assert "-b" in lines
    assert "+B" in lines


def test_diff_requires_exactly_two_inputs():
    left_id = _start_producer(b"a\nb\n")

    diff_job = initiate_from_multiinput_function(
        diff_output_processor,
        [],
        [_producer_stream(left_id)],
        _config(),
    )
    diff_id = diff_job["job_id"]

    _wait_until(lambda: context.jobs[diff_id].status == "done")
    job = context.jobs[diff_id]
    assert job.returncode == -999
    assert "exactly two input streams" in job.stderr


def test_initiate_from_multiinput_function_rejects_empty_or_non_list_inps():
    with pytest.raises(Exception, match="non-empty list"):
        initiate_from_multiinput_function(diff_output_processor, [], [], _config())
    with pytest.raises(Exception, match="non-empty list"):
        initiate_from_multiinput_function(diff_output_processor, [], None, _config())


def test_multi_input_stdout_reader_can_only_be_consumed_once():
    left_id = _start_producer(b"a\nb\nc\n")
    right_id = _start_producer(b"a\nB\nc\n")

    diff_id = initiate_from_multiinput_function(
        diff_output_processor,
        [],
        [_producer_stream(left_id), _producer_stream(right_id)],
        _config(),
    )["job_id"]

    _wait_until(lambda: context.jobs[diff_id].status == "done")

    reader = get_job_stdout_reader(diff_id, _config())
    assert reader() is not None
    with pytest.raises(Exception):
        reader()  # second consumer must be rejected loudly
