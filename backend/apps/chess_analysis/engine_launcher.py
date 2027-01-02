"""Becomes the engine, after binding the process to its worker and limiting its memory (ADR-0023).

Run as a program of its own: ``python -I -S engine_launcher.py <parent pid> <memory in MB> <engine>``. These calls
have to happen in the engine's process before the engine starts. Between ``fork`` and ``exec`` inside a worker with
threads they would not be safe, so this small program makes them and then replaces itself, keeping its process id.
It imports nothing from the project.
"""

import os
import sys

NOT_RUN = 126  # the exit code for "found, but could not be run", as in a shell
PR_SET_PDEATHSIG = 1


def main(parent: int, memory_mb: int, engine: str) -> int:
    if sys.platform == "linux":
        import ctypes
        import resource
        import signal

        # The kernel kills this process when the worker's thread that started it ends, however it ends.
        if ctypes.CDLL(None, use_errno=True).prctl(PR_SET_PDEATHSIG, int(signal.SIGKILL), 0, 0, 0) != 0:
            sys.stderr.write("the engine could not be bound to its worker\n")
            return 1
        if os.getppid() != parent:  # the worker ended before the line above
            return 1
        limit = memory_mb * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
    try:
        os.execv(engine, [engine])  # noqa: S606 - the operator's STOCKFISH_PATH, checked by the runner
    except OSError:
        return NOT_RUN


if __name__ == "__main__":
    sys.exit(main(int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]))
