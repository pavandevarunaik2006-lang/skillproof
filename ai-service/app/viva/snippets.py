"""Reads the code a viva question is built from (FR-CV-1).

A snippet is a window of lines around one evidence match, read from the ingested checkout.
Its hash covers the path, the line range and the text, so every question can be traced to
exactly the code it was built from.
"""

import hashlib
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from app.ingest.repos import IngestError, checkout_dir

LINES_BEFORE = 5
LINES_AFTER = 20
MAX_LINES = 60


@dataclass(frozen=True)
class Snippet:
    file_path: str
    line_start: int
    line_end: int
    code: str

    @property
    def sha256(self) -> str:
        header = f"{self.file_path}:{self.line_start}-{self.line_end}\n"
        return hashlib.sha256((header + self.code).encode("utf-8")).hexdigest()


def safe_file(root: Path, repo_key: str, file_path: str) -> Path:
    """The file inside the checkout. Absolute paths and '..' are refused."""
    relative = PurePosixPath(file_path)
    if relative.is_absolute() or ".." in relative.parts or not relative.parts:
        raise IngestError(400, "bad-file-path", "file_path must be a relative path inside the repository.")
    path = checkout_dir(root, repo_key).joinpath(*relative.parts)
    if not path.is_file():
        raise IngestError(404, "file-missing", f"{file_path} is not in the ingested repository.")
    return path


def read_lines(path: Path) -> list[str]:
    try:
        return path.read_text(encoding="utf-8").splitlines()
    except UnicodeDecodeError as error:
        raise IngestError(422, "not-text", f"{path.name} is not UTF-8 text.") from error


def read_snippet(root: Path, repo_key: str, file_path: str, line_start: int | None, line_end: int | None) -> Snippet:
    lines = read_lines(safe_file(root, repo_key, file_path))
    if not lines:
        raise IngestError(422, "empty-file", f"{file_path} is empty.")
    return window(file_path, lines, line_start or 1, line_end or line_start or 1)


def window(file_path: str, lines: list[str], match_start: int, match_end: int) -> Snippet:
    """Lines around the match: a little before, more after, never more than MAX_LINES."""
    match_start = max(1, min(match_start, len(lines)))
    match_end = max(match_start, min(match_end, len(lines)))
    start = max(1, match_start - LINES_BEFORE)
    end = min(len(lines), max(match_end, match_start) + LINES_AFTER)
    end = min(end, start + MAX_LINES - 1)
    return Snippet(file_path, start, end, "\n".join(lines[start - 1:end]))
