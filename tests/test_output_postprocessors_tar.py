"""Tests for the tar output postprocessor (``src/output_postprocessors/tar``).

Two things are covered here:

1. The overwrite semantics (``--overwrite`` default, ``--skip-old-files``,
   ``--keep-old-files``/``-k``) and the ``--filter=`` argument, by driving
   ``tar_output_processor`` directly with in-memory streams.

2. A regression test for the error-propagation contract: when extraction fails
   after the path has already been accepted (e.g. a non-directory / unwritable
   destination), the exception must be surfaced as a *finished* job with a
   non-zero ``exit_code`` and a non-empty ``stderr`` — which is exactly what the
   frontend's bulk-restore flow checks before showing the red error message.
"""

import io
import tarfile

import pytest

from src.output_postprocessors.tar import tar_output_processor, TarUsageError
from src.cli_proxy_caller.common_defs import Job
from src.cli_proxy_caller.job_task_processors.handle_task_from_function import (
    handler as run_function_job,
)


def _make_tar_bytes(files):
    """Build an uncompressed tar with the given ``{name: bytes}`` file entries."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as tf:
        for name, data in files.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tf.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def _extract(tar_bytes, *args):
    """Run the postprocessor with in-memory streams, returning (stdout, stderr)."""
    stdin = io.BytesIO(tar_bytes)
    stdout = io.StringIO()
    stderr = io.StringIO()
    tar_output_processor(stdin, stdout, stderr, *args)
    return stdout.getvalue(), stderr.getvalue()


# --- extraction / overwrite semantics ----------------------------------------


def test_extract_writes_files(tmp_path):
    _extract(_make_tar_bytes({"a.txt": b"hello", "b.txt": b"world"}), "-x", "-C", str(tmp_path))

    assert (tmp_path / "a.txt").read_bytes() == b"hello"
    assert (tmp_path / "b.txt").read_bytes() == b"world"


def test_extract_overwrites_existing_by_default(tmp_path):
    target = tmp_path / "a.txt"
    target.write_bytes(b"old")

    _extract(_make_tar_bytes({"a.txt": b"new"}), "-x", "-C", str(tmp_path))

    assert target.read_bytes() == b"new"


def test_skip_old_files_leaves_existing_untouched(tmp_path):
    target = tmp_path / "a.txt"
    target.write_bytes(b"old")

    _extract(
        _make_tar_bytes({"a.txt": b"new", "b.txt": b"fresh"}),
        "-x", "-C", str(tmp_path), "--skip-old-files",
    )

    assert target.read_bytes() == b"old"                  # existing kept
    assert (tmp_path / "b.txt").read_bytes() == b"fresh"  # new file restored


def test_keep_old_files_fails_on_existing(tmp_path):
    target = tmp_path / "a.txt"
    target.write_bytes(b"old")

    with pytest.raises(TarUsageError, match="Cannot open: File exists"):
        _extract(_make_tar_bytes({"a.txt": b"new"}), "-x", "-C", str(tmp_path), "-k")

    assert target.read_bytes() == b"old"  # not overwritten


# --- --filter= argument ------------------------------------------------------


def test_data_filter_extracts_clean_archive(tmp_path):
    _extract(_make_tar_bytes({"a.txt": b"x"}), "-x", "-C", str(tmp_path), "--filter=data")
    assert (tmp_path / "a.txt").read_bytes() == b"x"


def test_fully_trusted_filter_extracts_clean_archive(tmp_path):
    _extract(_make_tar_bytes({"a.txt": b"x"}), "-x", "-C", str(tmp_path), "--filter=fully_trusted")
    assert (tmp_path / "a.txt").read_bytes() == b"x"


def test_data_filter_rejects_parent_traversal(tmp_path):
    # `data` (unlike `fully_trusted`) refuses to write outside the destination.
    with pytest.raises(tarfile.OutsideDestinationError):
        _extract(_make_tar_bytes({"../evil.txt": b"x"}), "-x", "-C", str(tmp_path), "--filter=data")


def test_unknown_filter_value_raises():
    with pytest.raises(TarUsageError):
        _extract(_make_tar_bytes({"a.txt": b"x"}), "-x", "-C", "/tmp", "--filter=bogus")


def test_unknown_short_option_raises():
    with pytest.raises(TarUsageError):
        _extract(_make_tar_bytes({"a.txt": b"x"}), "-x", "-C", "/tmp", "-Z")


# --- error propagation (the frontend-facing contract) ------------------------


def test_extract_error_is_surfaced_as_failed_job(tmp_path):
    # A destination that is an existing *file* (not a directory) makes tarfile
    # raise while writing the first member. This stands in for any error that
    # only surfaces during extraction (permission denied, non-directory path, …)
    # — i.e. after the file picker has already accepted the path.
    #
    # We run the real python-fn job runner synchronously, so this pins the
    # contract the frontend's bulk-restore flow relies on: a failed extraction
    # becomes a finished job with a non-zero exit_code and a non-empty stderr.
    blocker = tmp_path / "not-a-directory"
    blocker.write_text("occupied")

    job = Job(job_id="regression", status="fresh")
    job.is_binary = False
    job.command = (
        tar_output_processor,
        ["-x", "-C", str(blocker)],
        io.BytesIO(_make_tar_bytes({"a.txt": b"x"})),
    )

    run_function_job(None, None, job)

    assert job.status == "done"
    assert job.returncode == -999
    assert job.stderr
