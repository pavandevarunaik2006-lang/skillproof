"""Cloning a selected repo and measuring per-file authorship (FR-EV-2, FR-EV-4).

Layout of one workspace:  <workspace root>/<repo key>/repo       the checkout
                          <workspace root>/<repo key>/meta.json  commit counts for the git rules

The GitHub token is passed to git through environment variables (GIT_CONFIG_*), so it is
never written to .git/config, a command line or a log.
"""

import base64
import json
import os
import re
import shutil
import stat
import subprocess
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

from app.analyzers.registry import iter_source_files

REPO_KEY = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
GITHUB_CLONE_URL = re.compile(r"^https://github\.com/[\w.-]+/[\w.-]+?(\.git)?$")
MAX_BLAMED_FILES = 2000


class IngestError(Exception):
    def __init__(self, status: int, problem: str, message: str):
        super().__init__(message)
        self.status = status
        self.problem = problem


@dataclass(frozen=True)
class FileAuthorship:
    path: str
    total_lines: int
    student_lines: int


@dataclass(frozen=True)
class IngestResult:
    repo_key: str
    head_sha: str
    size_bytes: int
    total_commits: int
    student_commits: int
    student_merges: int
    files: list[FileAuthorship]


def workspace(root: Path, repo_key: str) -> Path:
    """The workspace folder for a key. Keys are checked so no path can escape the root."""
    if not REPO_KEY.match(repo_key):
        raise IngestError(400, "bad-repo-key", "repo_key may only contain letters, digits, '-' and '_'.")
    return root / repo_key


def ingest(root: Path, repo_key: str, clone_url: str, branch: str, token: str | None,
           author_emails: list[str], max_bytes: int, timeout_s: int, allow_local: bool = False) -> IngestResult:
    if not (GITHUB_CLONE_URL.match(clone_url) or (allow_local and not clone_url.startswith("-"))):
        raise IngestError(400, "bad-clone-url", "Only https://github.com/<owner>/<repo> URLs can be cloned.")
    target = workspace(root, repo_key)
    remove_workspace(root, repo_key)
    target.mkdir(parents=True)
    checkout = target / "repo"

    _git(["clone", "--single-branch", "--branch", branch, "--no-tags", "--", clone_url, str(checkout)],
         cwd=target, token=token, timeout_s=timeout_s)
    size = _folder_size(checkout)
    if size > max_bytes:
        remove_workspace(root, repo_key)
        raise IngestError(413, "repo-too-large",
                          f"The repository is {size // (1024 * 1024)} MB; the limit is {max_bytes // (1024 * 1024)} MB.")

    emails = {e.strip().lower() for e in author_emails if e.strip()}
    head_sha = _git(["rev-parse", "HEAD"], cwd=checkout, timeout_s=timeout_s).strip()
    total, student, merges = _commit_counts(checkout, emails, timeout_s)
    files = _authorship(checkout, emails, timeout_s)

    meta = {"head_sha": head_sha, "total_commits": total, "student_commits": student, "student_merges": merges}
    (target / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    return IngestResult(repo_key, head_sha, size, total, student, merges, files)


def read_meta(root: Path, repo_key: str) -> dict:
    path = workspace(root, repo_key) / "meta.json"
    if not path.exists():
        raise IngestError(409, "workspace-missing", f"Repository {repo_key} is not ingested; ingest it again.")
    return json.loads(path.read_text(encoding="utf-8"))


def checkout_dir(root: Path, repo_key: str) -> Path:
    read_meta(root, repo_key)
    return workspace(root, repo_key) / "repo"


def remove_workspace(root: Path, repo_key: str) -> bool:
    target = workspace(root, repo_key)
    if not target.exists():
        return False
    _remove_tree(target)
    return True


def result_as_dict(result: IngestResult) -> dict:
    return asdict(result)


# ---------------------------------------------------------------- git helpers

def _git(args: list[str], cwd: Path, timeout_s: int, token: str | None = None) -> str:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_ASKPASS": "echo", "LC_ALL": "C"}
    if token:
        basic = base64.b64encode(f"x-access-token:{token}".encode()).decode()
        env |= {"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "http.extraHeader",
                "GIT_CONFIG_VALUE_0": f"Authorization: Basic {basic}"}
    try:
        completed = subprocess.run(["git", *args], cwd=cwd, env=env, capture_output=True, timeout=timeout_s,
                                   check=False)
    except subprocess.TimeoutExpired as exc:
        raise IngestError(504, "git-timeout", f"git {args[0]} took longer than {timeout_s} seconds.") from exc
    if completed.returncode != 0:
        # git's message can echo the URL but never the token, which only lives in the environment.
        detail = completed.stderr.decode("utf-8", errors="replace").strip().splitlines()[-1:] or ["unknown error"]
        raise IngestError(502, "git-failed", f"git {args[0]} failed: {detail[0]}")
    return completed.stdout.decode("utf-8", errors="replace")


def _commit_counts(checkout: Path, emails: set[str], timeout_s: int) -> tuple[int, int, int]:
    total = student = merges = 0
    for line in _git(["log", "--format=%ae%x09%P"], cwd=checkout, timeout_s=timeout_s).splitlines():
        email, _, parents = line.partition("\t")
        total += 1
        if email.lower() in emails:
            student += 1
            if len(parents.split()) > 1:
                merges += 1
    return total, student, merges


def _authorship(checkout: Path, emails: set[str], timeout_s: int) -> list[FileAuthorship]:
    tracked = set(_git(["ls-files", "-z"], cwd=checkout, timeout_s=timeout_s).split("\0"))
    results = []
    for source in iter_source_files(checkout):
        if source.path not in tracked:
            continue
        if len(results) >= MAX_BLAMED_FILES:
            break
        blame = _git(["blame", "--line-porcelain", "-w", "HEAD", "--", source.path], cwd=checkout,
                     timeout_s=timeout_s)
        authors = [line[len("author-mail <"):-1].lower() for line in blame.splitlines()
                   if line.startswith("author-mail <")]
        if authors:
            results.append(FileAuthorship(source.path, len(authors), sum(a in emails for a in authors)))
    return results


def _folder_size(folder: Path) -> int:
    return sum(p.stat().st_size for p in folder.rglob("*") if p.is_file() and not p.is_symlink())


def _remove_tree(folder: Path) -> None:
    """rmtree that also removes git's read-only object files on Windows."""

    def make_writable_and_retry(function, path, _info):
        os.chmod(path, stat.S_IWRITE)
        function(path)

    if sys.version_info >= (3, 12):
        shutil.rmtree(folder, onexc=make_writable_and_retry)
    else:  # Python 3.11 in the Docker image
        shutil.rmtree(folder, onerror=make_writable_and_retry)
