"""Chooses the analyzer for each file and walks a checked-out repository (FR-CC-2)."""

import logging
import os
from collections.abc import Iterator
from pathlib import Path

from app.analyzers import java, javascript, manifests, other_files, python_lang, sql
from app.analyzers.base import Match, SourceFile

log = logging.getLogger(__name__)

MAX_FILE_BYTES = 512 * 1024
SKIPPED_DIRECTORIES = {".git", "node_modules", "vendor", "dist", "build", "target", "out", ".venv", "venv",
                       "__pycache__", ".next", ".idea", ".vscode", "coverage", ".gradle"}
SKIPPED_SUFFIXES = (".min.js", ".min.css", ".bundle.js", ".map", "-lock.json", ".lock")


def analyze_file(source: SourceFile) -> list[Match]:
    """All matches in one file, for every skill. A file that fails to parse gives no matches."""
    try:
        if manifests.is_manifest(source):
            return manifests.analyze(source)
        if source.extension == "java":
            return java.analyze(source)
        if source.extension == "py":
            return python_lang.analyze(source)
        if source.extension in javascript.GRAMMAR_BY_EXTENSION:
            return javascript.analyze(source)
        if source.extension == "sql":
            return sql.analyze(source)
        if other_files.handles(source):
            return other_files.analyze(source)
    except Exception:  # one odd file must never fail the whole ClaimCheck job
        log.warning("Analyzer failed on %s", source.path, exc_info=True)
    return []


def iter_source_files(repo_dir: Path) -> Iterator[SourceFile]:
    """Text files of the repo worth analysing, with paths relative to the repo root using '/'."""
    for directory, subdirectories, filenames in os.walk(repo_dir):
        subdirectories[:] = sorted(d for d in subdirectories if d not in SKIPPED_DIRECTORIES)
        for filename in sorted(filenames):
            path = Path(directory, filename)
            if path.is_symlink() or filename.endswith(SKIPPED_SUFFIXES) or path.stat().st_size > MAX_FILE_BYTES:
                continue
            try:
                content = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            yield SourceFile(path.relative_to(repo_dir).as_posix(), content)


def analyze_repo(repo_dir: Path, skill: str) -> list[Match]:
    matches = []
    for source in iter_source_files(repo_dir):
        matches.extend(m for m in analyze_file(source) if m.skill == skill)
    return matches
