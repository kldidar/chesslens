"""H.264/MP4 encoding through an FFmpeg subprocess fed with raw RGB frames on stdin.

Output is written to a temporary file next to the destination and atomically renamed only after
FFmpeg exits successfully, so a crashed or cancelled render never leaves a truncated MP4 behind.
The flags make the output reproducible for a given FFmpeg build: fixed thread count, bit-exact
muxing and no metadata (no creation time, no encoder string in the container).
"""

from __future__ import annotations

import contextlib
import logging
import os
import subprocess
import tempfile
from pathlib import Path
from types import TracebackType

from PIL import Image

from .ffmpeg import resolve_ffmpeg

logger = logging.getLogger(__name__)
ENCODER_THREADS = 4


class EncoderError(RuntimeError):
    """FFmpeg failed. The message is safe to show; details go to the server log only."""


def ffmpeg_command(ffmpeg: str, width: int, height: int, fps: int, output: Path) -> list[str]:
    return [
        ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(fps), "-i", "pipe:0",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-tune", "animation",
        "-pix_fmt", "yuv420p", "-g", str(fps * 2), "-threads", str(ENCODER_THREADS),
        "-movflags", "+faststart", "-fflags", "+bitexact", "-flags:v", "+bitexact",
        "-map_metadata", "-1", "-metadata:s:v:0", "handler_name=", "-f", "mp4", "-y", str(output),
    ]


class Mp4Encoder:
    def __init__(self, destination: Path, width: int, height: int, fps: int) -> None:
        self.destination = destination
        self.size = (width, height)
        self.fps = fps
        self.frames = 0
        self._proc: subprocess.Popen[bytes] | None = None
        self._tmp: Path | None = None
        self._stderr: tempfile._TemporaryFileWrapper[bytes] | None = None

    def __enter__(self) -> Mp4Encoder:
        self.destination.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".render-", suffix=".mp4", dir=self.destination.parent)
        os.close(fd)
        self._tmp = Path(tmp)
        self._stderr = tempfile.NamedTemporaryFile(prefix="ffmpeg-", suffix=".log")
        try:
            command = ffmpeg_command(resolve_ffmpeg(), *self.size, self.fps, self._tmp)
            self._proc = subprocess.Popen(  # noqa: S603 - arguments are constructed, never user input
                command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=self._stderr
            )
        except OSError as exc:  # __exit__ does not run when __enter__ raises: clean up here
            logger.error("Could not start FFmpeg: %s", exc)
            self.abort()
            raise EncoderError("The video encoder is not available on the server.") from exc
        return self

    def write(self, frame: Image.Image) -> None:
        if frame.size != self.size or frame.mode != "RGB":
            raise ValueError(f"frame must be RGB {self.size}, got {frame.mode} {frame.size}")
        assert self._proc is not None and self._proc.stdin is not None
        try:
            self._proc.stdin.write(frame.tobytes())
        except BrokenPipeError as exc:
            self._fail("FFmpeg stopped accepting frames")
            raise EncoderError("The video encoder stopped unexpectedly.") from exc
        self.frames += 1

    def finish(self, timeout: float = 600) -> int:
        """Close the stream, wait for FFmpeg and move the file into place. Returns its size."""
        assert self._proc is not None and self._proc.stdin is not None and self._tmp is not None
        self._proc.stdin.close()
        try:
            code = self._proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired as exc:
            self._fail("FFmpeg timed out")
            raise EncoderError("Encoding the video took too long.") from exc
        if code != 0 or self.frames == 0:
            self._fail(f"FFmpeg exited with code {code} after {self.frames} frames")
            raise EncoderError("The video could not be encoded.")
        os.replace(self._tmp, self.destination)
        self._tmp = None
        self._close_log()
        return self.destination.stat().st_size

    def abort(self) -> None:
        if self._proc is not None:
            if self._proc.poll() is None:
                self._proc.kill()
                self._proc.wait(timeout=30)
            self._close_stdin()
        if self._tmp is not None:
            self._tmp.unlink(missing_ok=True)
            self._tmp = None
        self._close_log()

    def _fail(self, reason: str) -> None:
        detail = ""
        if self._stderr is not None:
            self._stderr.flush()
            self._stderr.seek(0)
            detail = self._stderr.read()[-2000:].decode(errors="replace")
        logger.error("%s: %s", reason, detail.strip())
        self.abort()

    def _close_stdin(self) -> None:
        # The worker outlives a failed or cancelled render, so its end of the pipe must not stay open.
        stdin = self._proc.stdin if self._proc is not None else None
        if stdin is not None and not stdin.closed:
            # FFmpeg is gone, so flushing the rest of the buffer fails; the pipe is closed all the same.
            with contextlib.suppress(OSError):
                stdin.close()

    def _close_log(self) -> None:
        if self._stderr is not None:
            self._stderr.close()
            self._stderr = None

    def __exit__(
        self, exc_type: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None
    ) -> None:
        if exc_type is not None or self._tmp is not None:
            self.abort()
