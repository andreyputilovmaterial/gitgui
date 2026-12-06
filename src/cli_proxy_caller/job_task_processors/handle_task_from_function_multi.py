
from datetime import datetime, timezone # for setting "created_at", "initiated_at", "last_polled_at"...
from dataclasses import dataclass
from typing import Any, Callable
import os
from threading import Lock
from dataclasses import field


@dataclass
class JobInternalData:
    fn: Callable
    args: Any
    inps: Any
    stdout_reader_lock: Lock = field(default_factory=Lock, repr=False)
    stdout_writable_buf: Any | None = None
    stdout_readonly_buf: Any | None = None
    stderr_writable_buf: Any | None = None
    stderr_readonly_buf: Any | None = None
    def __del__(self):
        try:
            self.stdout_readonly_buf.close()
        except:
            pass
        try:
            self.stderr_readonly_buf.close()
        except:
            pass


def consume_all(buffer, is_binary):
    chunks = []
    while True:
        chunk = buffer.read()
        if not chunk:
            break
        chunks.append(chunk)
    return (b'' if is_binary else '').join(chunks)


def handler(context,task,job):
    """Run a multi-input pipe participant as a pure-Python function.

    This mirrors `handle_task_from_function.py` but for participants whose input
    is a *list* of file objects (multiple producers) instead of a single stream.
    The function contract is:

        fn(stdin_streams, stdout_stream, stderr_stream, *args)

    where `stdin_streams` is a non-empty list/tuple of readable file objects.
    Each stream is the stdout reader of an upstream producer; the participant is
    responsible for reading all of them (a diff reads exactly two).
    """

    fn, args, inps = job.command
    options = None

    try:
        with job.lock:
            # set initial properties on job, before start
            if job.status != "fresh":
                raise Exception(f'Can only call new task on context.jobs with status "fresh" (job_id: "{job.job_id}")')
            job.status = "running"
            job.command = fn.__name__
            job.execution_started_at = datetime.now(timezone.utc)
            job.last_activity_at = job.execution_started_at

            stdout_read_fd, stdout_write_fd = os.pipe()
            stderr_read_fd, stderr_write_fd = os.pipe()
            # buffering=1 is line buffering, which io.open does not support in
            # binary mode (it warns and falls back). For binary use buffering=0
            # (unbuffered) so streamed bytes hit the pipe immediately.
            write_buffering = 1 if not job.is_binary else 0
            stdout_writable_buf = os.fdopen(
                stdout_write_fd,
                "w",
                encoding = "utf-8",
                buffering = write_buffering,
            ) if not job.is_binary else os.fdopen(
                stdout_write_fd,
                "wb",
                buffering = write_buffering,
            )
            stdout_readonly_buf = os.fdopen(
                stdout_read_fd,
                "r",
                encoding = "utf-8",
            ) if not job.is_binary else os.fdopen(
                stdout_read_fd,
                "rb",
            )
            stderr_writable_buf = os.fdopen(
                stderr_write_fd,
                "w",
                encoding = "utf-8",
                buffering = write_buffering,
            ) if not job.is_binary else os.fdopen(
                stderr_write_fd,
                "wb",
                buffering = write_buffering,
            )
            stderr_readonly_buf = os.fdopen(
                stderr_read_fd,
                "r",
                encoding = "utf-8",
            ) if not job.is_binary else os.fdopen(
                stderr_read_fd,
                "rb",
            )

            job.job_data = JobInternalData(
                fn = fn,
                args = args,
                inps = inps,
                stdout_writable_buf = stdout_writable_buf,
                stdout_readonly_buf = stdout_readonly_buf,
                stderr_writable_buf = stderr_writable_buf,
                stderr_readonly_buf = stderr_readonly_buf,
            )
            options = job.options # example: { stdout_chunk_size: 8, stderr_chunk_size: 4, }
            job.stdout = None if job.is_binary else ''
            job.stderr = ''
        if not options:
            options = {}

        try:
            try:
                stdout_requested_data = {
                    'counter': 0,
                }
                def stdout_reader():
                    with job.job_data.stdout_reader_lock:
                        if stdout_requested_data['counter']>0:
                            raise Exception('repeatedly requested stdout_reader on pipe: pipe should only be consumed once; please investigate')
                        stdout_requested_data['counter'] += 1
                        return job.job_data.stdout_readonly_buf

                with job.lock:
                    job.stdout_reader = stdout_reader
                try:
                    try:
                        fn(inps,stdout_writable_buf,stderr_writable_buf,*args)
                    finally:
                        try:
                            stdout_writable_buf.close()
                        except:
                            pass
                        try:
                            stderr_writable_buf.close()
                        except:
                            pass
                    with job.lock:
                        job.status = "done"
                        job.returncode = 0
                        job.stderr += consume_all(stderr_readonly_buf,is_binary=False)
                except Exception as e:
                    with job.lock:
                        job.status = "done"
                        job.returncode = -999
                        job.stderr += str(e)
                        if not job.is_binary:
                            job.stdout += consume_all(stdout_readonly_buf,is_binary=job.is_binary)
                        job.stderr += consume_all(stderr_readonly_buf,is_binary=False)

            except Exception as e:
                with job.lock:
                    job.status = "error"
                    job.returncode = -999
                    job.stderr += str(e)
                    if not job.is_binary:
                        job.stdout += consume_all(stdout_readonly_buf,is_binary=job.is_binary)
                    job.stderr += consume_all(stderr_readonly_buf,is_binary=False)

        finally:
            with job.lock:
                job.execution_finished_at = datetime.now(timezone.utc)
                job.last_activity_at = job.execution_finished_at

    finally:
        pass

