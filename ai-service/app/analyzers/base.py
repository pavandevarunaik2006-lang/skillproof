"""Shared types for ClaimCheck analyzers (FR-CC-2).

An analyzer reads one file and returns Matches. Each match names the skill it supports,
the rule that fired, where in the file it fired, and the evidence level the rule gives:

    1 = mentioned (manifest, certificate, report)
    2 = used in code
    3 = used non-trivially (for example custom hooks, joins with transactions, tests)

Analyzers are plain rules. No LLM is involved, so the same file always gives the same matches.
"""

from dataclasses import dataclass
from enum import StrEnum


class EvidenceType(StrEnum):
    CODE = "CODE"
    MANIFEST = "MANIFEST"
    CERTIFICATE = "CERTIFICATE"
    REPORT = "REPORT"


@dataclass(frozen=True)
class Match:
    skill: str
    rule_id: str
    level: int
    file_path: str
    line_start: int | None
    line_end: int | None
    type: EvidenceType = EvidenceType.CODE


@dataclass(frozen=True)
class SourceFile:
    """A file to analyse: its path relative to the repo root and its text."""

    path: str
    text: str

    @property
    def extension(self) -> str:
        name = self.path.rsplit("/", 1)[-1].lower()
        return name.rsplit(".", 1)[-1] if "." in name else ""

    @property
    def name(self) -> str:
        return self.path.rsplit("/", 1)[-1]


class Findings:
    """Collects matches for one file, keeping the first hit of each (skill, rule) pair.

    One hit per rule per file is enough evidence and keeps the evidence list readable.
    """

    def __init__(self, path: str, evidence_type: EvidenceType = EvidenceType.CODE):
        self.path = path
        self.evidence_type = evidence_type
        self._matches: dict[tuple[str, str], Match] = {}

    def add(self, skill: str, rule_id: str, level: int, line_start: int, line_end: int | None = None) -> None:
        key = (skill, rule_id)
        if key not in self._matches:
            self._matches[key] = Match(skill, rule_id, level, self.path, line_start,
                                       line_end if line_end is not None else line_start, self.evidence_type)

    def matches(self) -> list[Match]:
        return list(self._matches.values())


def line_of(text: str, offset: int) -> int:
    """1-based line number of a character offset."""
    return text.count("\n", 0, offset) + 1
