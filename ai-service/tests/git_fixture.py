"""Builds a small local git repo with two authors, for ingest and ClaimCheck tests."""

import subprocess
from pathlib import Path

STUDENT = "student@example.edu"
TEAMMATE = "teammate@example.edu"


def _git(repo: Path, *args: str, email: str = STUDENT) -> None:
    subprocess.run(["git", "-c", f"user.email={email}", "-c", "user.name=Someone", "-c", "commit.gpgsign=false",
                    *args], cwd=repo, check=True, capture_output=True)


def commit_file(repo: Path, path: str, content: str, email: str, message: str = "change") -> None:
    target = repo / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    _git(repo, "add", path, email=email)
    _git(repo, "commit", "-m", message, email=email)


def make_repo(root: Path, student_commits: int = 5) -> Path:
    """main branch: Java and SQL by the student, one JS file mostly by a teammate."""
    repo = root / "origin"
    repo.mkdir()
    _git(repo, "init", "-b", "main")
    commit_file(repo, "src/OrderService.java",
                "@Service\nclass OrderService {\n  @Transactional\n  void place() {}\n}\n", STUDENT)
    commit_file(repo, "db/schema.sql", "CREATE TABLE orders (id INT, FOREIGN KEY (id) REFERENCES c(id));\n", STUDENT)
    commit_file(repo, "web/app.js", "function a() {}\nfunction b() {}\nfunction c() {}\nfunction d() {}\n", TEAMMATE)
    commit_file(repo, "web/app.js", "function a() {}\nfunction b() {}\nfunction c() {}\nfunction student() {}\n",
                STUDENT)
    for number in range(student_commits - 3):
        commit_file(repo, f"notes/n{number}.md", f"note {number}\n", STUDENT)
    return repo
