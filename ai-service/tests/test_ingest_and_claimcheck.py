"""Ingest (FR-EV-2, FR-EV-4) and ClaimCheck over an ingested repo (FR-CC-2)."""

import pytest

from app import claimcheck
from app.analyzers.base import EvidenceType
from app.ingest.repos import IngestError, ingest, read_meta, remove_workspace, workspace
from tests.git_fixture import STUDENT, TEAMMATE, make_repo

MB = 1024 * 1024


@pytest.fixture
def origin(tmp_path):
    return make_repo(tmp_path)


def run_ingest(tmp_path, origin, key="repo-1", emails=(STUDENT,), max_bytes=50 * MB):
    return ingest(tmp_path / "ws", key, str(origin), "main", None, list(emails), max_bytes, 60, allow_local=True)


def test_ingest_records_authorship_per_file(tmp_path, origin):
    result = run_ingest(tmp_path, origin)
    shares = {f.path: (f.student_lines, f.total_lines) for f in result.files}

    assert shares["src/OrderService.java"] == (5, 5)
    assert shares["web/app.js"] == (1, 4)  # the teammate wrote three of four lines
    assert len(result.head_sha) == 40
    assert (result.total_commits, result.student_commits, result.student_merges) == (6, 5, 0)


def test_author_emails_match_case_insensitively(tmp_path, origin):
    result = run_ingest(tmp_path, origin, emails=(STUDENT.upper(),))

    assert {f.path: f.student_lines for f in result.files}["src/OrderService.java"] == 5


def test_teammate_view_of_the_same_repo(tmp_path, origin):
    result = run_ingest(tmp_path, origin, emails=(TEAMMATE,))

    assert {f.path: f.student_lines for f in result.files}["web/app.js"] == 3


def test_repos_over_the_size_limit_are_rejected_and_removed(tmp_path, origin):
    with pytest.raises(IngestError) as error:
        run_ingest(tmp_path, origin, max_bytes=100)

    assert error.value.status == 413
    assert not workspace(tmp_path / "ws", "repo-1").exists()


def test_reingest_replaces_the_old_workspace(tmp_path, origin):
    run_ingest(tmp_path, origin)
    (workspace(tmp_path / "ws", "repo-1") / "repo" / "stale.txt").write_text("x", encoding="utf-8")

    run_ingest(tmp_path, origin)

    assert not (workspace(tmp_path / "ws", "repo-1") / "repo" / "stale.txt").exists()


@pytest.mark.parametrize("url", ["http://github.com/a/b", "https://evil.example/a/b", "file:///etc", "--upload-pack=x"])
def test_only_github_https_urls_are_cloned_in_production(tmp_path, url):
    with pytest.raises(IngestError) as error:
        ingest(tmp_path, "repo-1", url, "main", None, [], MB, 5, allow_local=False)

    assert error.value.problem == "bad-clone-url"


@pytest.mark.parametrize("key", ["../escape", "a/b", "", "x" * 65, "C:\\x"])
def test_repo_keys_cannot_escape_the_workspace(tmp_path, key):
    with pytest.raises(IngestError) as error:
        workspace(tmp_path, key)

    assert error.value.problem == "bad-repo-key"


def test_unknown_branch_fails_cleanly(tmp_path, origin):
    with pytest.raises(IngestError) as error:
        ingest(tmp_path / "ws", "repo-1", str(origin), "no-such-branch", None, [], MB, 60, allow_local=True)

    assert error.value.problem == "git-failed"


def test_claimcheck_reads_the_ingested_checkout(tmp_path, origin):
    run_ingest(tmp_path, origin)

    found = claimcheck.run(tmp_path / "ws", "transactions", ["Transactions"], ["repo-1"], [])

    assert {(s.match.rule_id, s.match.file_path, s.repo_key) for s in found} == {
        ("TX-ANNOTATION", "src/OrderService.java", "repo-1")}


def test_claimcheck_lists_strongest_evidence_first(tmp_path, origin):
    run_ingest(tmp_path, origin)

    levels = [s.match.level for s in claimcheck.run(tmp_path / "ws", "db-design", ["Database design"], ["repo-1"], [])]

    assert levels == sorted(levels, reverse=True) and levels[0] == 3


def test_git_skill_comes_from_commit_history(tmp_path, origin):
    run_ingest(tmp_path, origin)

    found = claimcheck.run(tmp_path / "ws", "git", ["Git"], ["repo-1"], [])

    assert [(s.match.rule_id, s.match.line_start) for s in found] == [("GIT-COMMIT-HISTORY", None)]
    assert read_meta(tmp_path / "ws", "repo-1")["student_commits"] == 5


@pytest.mark.parametrize("meta,expected", [
    ({"student_commits": 4, "student_merges": 0}, []),
    ({"student_commits": 5, "student_merges": 0}, ["GIT-COMMIT-HISTORY"]),
    ({"student_commits": 9, "student_merges": 2}, ["GIT-COMMIT-HISTORY", "GIT-MERGE-COMMITS"]),
    ({}, []),
])
def test_git_history_rules(meta, expected):
    assert [m.rule_id for m in claimcheck.git_history_matches(meta)] == expected


def test_claimcheck_includes_documents_at_level_one(tmp_path):
    documents = [claimcheck.Document(7, EvidenceType.CERTIFICATE, "java-cert.pdf", "Oracle course\nJava SE 17\n")]

    found = claimcheck.run(tmp_path, "java", ["Java"], [], documents)

    assert len(found) == 1
    assert found[0].document_id == 7 and found[0].repo_key is None
    assert (found[0].match.level, found[0].match.type, found[0].match.line_start) == (1, EvidenceType.CERTIFICATE, 2)


def test_claimcheck_on_a_missing_workspace_asks_for_reingest(tmp_path):
    with pytest.raises(IngestError) as error:
        claimcheck.run(tmp_path, "java", ["Java"], ["repo-9"], [])

    assert error.value.status == 409


def test_remove_workspace(tmp_path, origin):
    run_ingest(tmp_path, origin)

    assert remove_workspace(tmp_path / "ws", "repo-1") is True
    assert remove_workspace(tmp_path / "ws", "repo-1") is False
