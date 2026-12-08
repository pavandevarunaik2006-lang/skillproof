"""ClaimCheck for one skill (FR-CC-2, FR-EV-3): analyzers over ingested repos, plus documents."""

from dataclasses import dataclass
from pathlib import Path

from app.analyzers.base import EvidenceType, Match
from app.analyzers.documents import find_mention
from app.analyzers.registry import analyze_repo
from app.ingest.repos import checkout_dir, read_meta

MIN_COMMITS_FOR_GIT_EVIDENCE = 5
MAX_MATCHES_PER_SOURCE = 60


@dataclass(frozen=True)
class SourcedMatch:
    """A match plus where it came from: a repo key or a document ID (exactly one is set)."""

    match: Match
    repo_key: str | None = None
    document_id: int | None = None


@dataclass(frozen=True)
class Document:
    document_id: int
    kind: EvidenceType
    filename: str
    text: str


def run(workspace_root: Path, skill: str, skill_names: list[str], repo_keys: list[str],
        documents: list[Document]) -> list[SourcedMatch]:
    results: list[SourcedMatch] = []
    for key in repo_keys:
        repo_matches = analyze_repo(checkout_dir(workspace_root, key), skill)
        if skill == "git":
            repo_matches += git_history_matches(read_meta(workspace_root, key))
        results += [SourcedMatch(m, repo_key=key) for m in _strongest_first(repo_matches)]
    for document in documents:
        mention = find_mention(document.kind, document.filename, document.text, skill, skill_names)
        if mention is not None:
            results.append(SourcedMatch(mention, document_id=document.document_id))
    return results


def git_history_matches(meta: dict) -> list[Match]:
    """The git skill is shown by the student's own commit history, not by any one file."""
    matches = []
    if meta.get("student_commits", 0) >= MIN_COMMITS_FOR_GIT_EVIDENCE:
        matches.append(Match("git", "GIT-COMMIT-HISTORY", 2, "git log", None, None))
    if meta.get("student_merges", 0) >= 1:
        matches.append(Match("git", "GIT-MERGE-COMMITS", 3, "git log", None, None))
    return matches


def _strongest_first(matches: list[Match]) -> list[Match]:
    """Highest level first, then by file, capped so a huge repo gives a readable list."""
    ordered = sorted(matches, key=lambda m: (-m.level, m.file_path, m.line_start or 0, m.rule_id))
    return ordered[:MAX_MATCHES_PER_SOURCE]
