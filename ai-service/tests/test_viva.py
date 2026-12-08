"""CodeViva: snippets, question checks, grading with retry, and modify tasks (FR-CV-1..4)."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

from app.ingest.repos import IngestError
from app.llm.client import LLMCallRecord, LLMClient, LLMResult, Purpose
from app.llm.fake import FakeLLMClient
from app.viva import modify
from app.viva.grade import GradeStatus, grade_answer
from app.viva.questions import Question, SourcedSnippet, check_questions, generate, interleave
from app.viva.sandbox import RunResult, SandboxUnavailable
from app.viva.snippets import Snippet, read_snippet, window
from tests.conftest import TEST_TOKEN

HEADERS = {"X-Service-Token": TEST_TOKEN}
CALC = "def add(a, b):\n    return a + b\n\n\ndef twice(x):\n    return add(x, x)\n"


def make_workspace(root: Path, files: dict[str, str], key: str = "repo-1") -> Path:
    """A minimal ingested workspace: meta.json plus a checkout folder."""
    folder = root / key
    for path, content in files.items():
        target = folder / "repo" / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
    (folder / "meta.json").write_text(json.dumps({"head_sha": "abc"}), encoding="utf-8")
    return root


class LocalPythonSandbox:
    """Runs the python layout the way the sandbox runner does, but on this machine (tests only)."""

    def __init__(self, tmp: Path):
        self.tmp = tmp
        self.runs = 0

    def run(self, language: str, files: dict[str, str]) -> RunResult:
        assert language == "python"
        self.runs += 1
        work = self.tmp / f"run{self.runs}"
        for path, content in files.items():
            (work / path).parent.mkdir(parents=True, exist_ok=True)
            (work / path).write_text(content, encoding="utf-8")
        done = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "test"], cwd=work,
                              capture_output=True, text=True, timeout=60,
                              env={"PYTHONPATH": str(work / "src"), "PYTHONDONTWRITEBYTECODE": "1",
                                   "SYSTEMROOT": "C:\\Windows", "PATH": ""})
        return RunResult("passed" if done.returncode == 0 else "failed", done.returncode, 1, done.stdout)


class FixedSandbox:
    def __init__(self, *results: RunResult | Exception):
        self.results = list(results)

    def run(self, language, files):
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


class ScriptedLLM(LLMClient):
    """Returns the given outputs in order; an Exception in the list is raised instead."""

    name = "scripted"

    def __init__(self, *outputs):
        self.outputs = list(outputs)
        self.calls = 0

    def complete_json(self, purpose, prompt, variables):
        self.calls += 1
        out = self.outputs.pop(0)
        if isinstance(out, Exception):
            raise out
        return LLMResult(data=out, call=LLMCallRecord(purpose=purpose, model="s", prompt_hash="0" * 64,
                                                      input_tokens=1, output_tokens=1, latency_ms=0,
                                                      schema_valid=True))


# ------------------------------------------------------------------ snippets

LINES = [f"line {n}" for n in range(1, 201)]


@pytest.mark.parametrize("match,expected", [
    ((50, 52), (45, 72)),     # 5 before, 20 after the match end
    ((2, 2), (1, 22)),        # clipped at the top
    ((198, 200), (193, 200)),  # clipped at the bottom
    ((10, 150), (5, 64)),     # long match capped at 60 lines
    ((500, 600), (195, 200)),  # out of range is clamped to the file
])
def test_snippet_window(match, expected):
    s = window("a.py", LINES, *match)
    assert (s.line_start, s.line_end) == expected
    assert s.code.splitlines()[0] == f"line {expected[0]}"


def test_snippet_hash_covers_path_range_and_text():
    a = Snippet("a.py", 1, 2, "x")
    assert a.sha256 != Snippet("b.py", 1, 2, "x").sha256
    assert a.sha256 != Snippet("a.py", 1, 3, "x").sha256
    assert a.sha256 != Snippet("a.py", 1, 2, "y").sha256
    assert a.sha256 == Snippet("a.py", 1, 2, "x").sha256


@pytest.mark.parametrize("path", ["../secret.py", "/etc/passwd", "src/../../x.py"])
def test_snippet_paths_cannot_escape_the_checkout(tmp_path, path):
    root = make_workspace(tmp_path, {"calc.py": CALC})
    with pytest.raises(IngestError) as error:
        read_snippet(root, "repo-1", path, 1, 1)
    assert error.value.status == 400


def test_missing_file_is_reported(tmp_path):
    root = make_workspace(tmp_path, {"calc.py": CALC})
    with pytest.raises(IngestError) as error:
        read_snippet(root, "repo-1", "other.py", 1, 1)
    assert error.value.status == 404


# ------------------------------------------------------------------ questions

SOURCED = SourcedSnippet(7, Snippet("src/calc.py", 10, 30, "code"))


def q(text="Why does this loop stop early?", file_path="src/calc.py", start=12, end=14):
    return {"text": text, "file_path": file_path, "line_start": start, "line_end": end}


@pytest.mark.parametrize("question,kept", [
    (q(), True),
    (q(file_path="src/other.py"), False),          # must cite the snippet's file
    (q(start=5, end=12), False),                    # starts before the snippet
    (q(start=25, end=31), False),                   # ends after the snippet
    (q(start=20, end=15), False),                   # reversed range
    (q(text="Did you cheat on this function?"), False),
    (q(text="Was this AI-generated or written by you?"), False),
])
def test_questions_must_cite_the_snippet_and_avoid_intent(question, kept):
    questions, dropped, schema_ok = check_questions({"questions": [question]}, SOURCED)
    assert schema_ok
    assert (len(questions) == 1) is kept
    assert dropped == (0 if kept else 1)


def test_duplicate_questions_are_dropped_and_bad_output_is_marked():
    questions, dropped, _ = check_questions({"questions": [q(), q(text="why does this loop stop early?")]}, SOURCED)
    assert len(questions) == 1 and dropped == 1
    assert check_questions({"questions": "nope"}, SOURCED) == ([], 0, False)
    assert check_questions(["not", "a", "dict"], SOURCED)[2] is False


def test_interleave_takes_one_from_each_snippet_in_turn():
    def make(tag, n):
        return [Question(0, tag, f"{tag}{i}", "f", 1, 1) for i in range(n)]

    out = interleave([make("a", 3), make("b", 1), make("c", 3)], 5)
    assert [x.text for x in out] == ["a0", "b0", "c0", "a1", "c1"]


def test_generate_with_the_fake_llm_varies_with_the_seed(registry):
    prompt = registry.latest("viva_questions")
    snippets = [SourcedSnippet(1, Snippet("a.py", 1, 20, "x = 1")), SourcedSnippet(2, Snippet("b.py", 5, 25, "y"))]

    first = generate(FakeLLMClient(), prompt, "Python", "seed-1", snippets)
    again = generate(FakeLLMClient(), prompt, "Python", "seed-1", snippets)
    other = generate(FakeLLMClient(), prompt, "Python", "seed-2", snippets)

    assert len(first.questions) == 5 and len(first.calls) == 2
    assert {x.evidence_id for x in first.questions} == {1, 2}
    assert [x.text for x in first.questions] == [x.text for x in again.questions]
    assert [x.text for x in first.questions] != [x.text for x in other.questions]
    assert prompt.version >= 2 and "{{seed}}" in prompt.text


# ------------------------------------------------------------------ grading

def grade(llm, answer="The loop stops at the first match. That saves time."):
    from app.prompts import Prompt

    return grade_answer(llm, Prompt("viva_grade", 1, "{{question}}{{file_path}}{{line_start}}{{line_end}}"
                                    "{{snippet}}{{answer}}"), "Why?", "a.py", 1, 5, "code", answer)


def test_empty_answer_scores_zero_without_calling_the_llm():
    llm = ScriptedLLM()
    outcome = grade(llm, answer="   ")
    assert (outcome.status, outcome.score, llm.calls) == (GradeStatus.GRADED, 0, 0)


def test_valid_grade_is_accepted():
    outcome = grade(ScriptedLLM({"score": 2, "quote": "The loop stops", "rationale": "Refers to the code."}))
    assert (outcome.status, outcome.score, outcome.quote) == (GradeStatus.GRADED, 2, "The loop stops")
    assert [c.schema_valid for c in outcome.calls] == [True]


def test_invalid_grade_is_retried_once():
    outcome = grade(ScriptedLLM({"score": 2, "quote": "not in the answer", "rationale": "x"},
                                {"score": 3, "quote": "That saves time.", "rationale": "Trade-off named."}))
    assert (outcome.status, outcome.score) == (GradeStatus.GRADED, 3)
    assert [c.schema_valid for c in outcome.calls] == [False, True]


@pytest.mark.parametrize("outputs", [
    [{"score": 5, "quote": "The loop", "rationale": "x"}, {"score": 2, "quote": "invented", "rationale": "x"}],
    [{"score": 2}, {"verdict": "SUPPORTED"}],
    [RuntimeError("provider down"), RuntimeError("provider down")],
])
def test_two_bad_attempts_flag_the_answer_for_faculty(outputs):
    outcome = grade(ScriptedLLM(*outputs))
    assert outcome.status is GradeStatus.FLAGGED
    assert outcome.score is None and outcome.reason
    assert all(not c.schema_valid for c in outcome.calls)


# ------------------------------------------------------------------ modify tasks

def create(root, sandbox, llm=None, path="calc.py"):
    from app.prompts import PromptRegistry

    prompt = PromptRegistry(Path(__file__).resolve().parents[1] / "prompts").latest("modify_task")
    return modify.create_task(root, "task-1", "repo-1", path, 1, 2, "Python", llm or FakeLLMClient(), prompt, sandbox)


def test_task_is_ready_only_after_the_sandbox_check(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    sandbox = LocalPythonSandbox(tmp_path)

    task = create(root, sandbox)

    assert task.status is modify.TaskStatus.READY, task.reason
    assert "sp_double" in task.instruction and task.original == CALC
    assert sandbox.runs == 2  # fails on the original, passes on the reference
    assert not (root / "task-1" / "test.txt").read_text(encoding="utf-8") == ""


def test_submission_runs_the_hidden_tests_and_stores_a_patch(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    sandbox = LocalPythonSandbox(tmp_path)
    create(root, sandbox)

    unchanged = modify.run_submission(root, "task-1", CALC, sandbox)
    changed = modify.run_submission(root, "task-1", CALC + "\n\ndef sp_double(v):\n    return 2 * v\n", sandbox)

    assert (unchanged.passed, unchanged.status, unchanged.patch) == (False, "failed", "")
    assert changed.passed and changed.summary == "All hidden tests passed."
    assert "+def sp_double(v):" in changed.patch
    assert changed.log_ref == "task-1/runs/run-2.log"
    assert (root / "task-1" / "runs" / "run-2.log").exists()


@pytest.mark.parametrize("files,path,reason", [
    ({"main.go": "package main\n"}, "main.go", "no test runner"),
    ({"big.py": "x = 1\n" * 500}, "big.py", "too long"),
])
def test_task_is_unavailable_for_files_it_cannot_test(tmp_path, files, path, reason):
    root = make_workspace(tmp_path / "ws", files)
    task = create(root, FixedSandbox(), path=path)
    assert task.status is modify.TaskStatus.UNAVAILABLE and reason in task.reason
    assert task.calls == []


def test_tests_that_already_pass_are_rejected_then_retried(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    passing = RunResult("passed", 0, 1, "")
    task = create(root, FixedSandbox(passing, passing))
    assert task.status is modify.TaskStatus.UNAVAILABLE
    assert task.reason == "tests do not fail on the current file"
    assert [c.schema_valid for c in task.calls] == [False, False]


def test_reference_that_fails_is_rejected(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    failing = RunResult("failed", 1, 1, "")
    task = create(root, FixedSandbox(failing, failing, failing, RunResult("passed", 0, 1, "")))
    assert task.status is modify.TaskStatus.READY  # the second attempt verified
    assert [c.schema_valid for c in task.calls] == [False, True]


def test_bad_test_file_names_are_refused(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    bad = {"instruction": "Add a function that doubles numbers please.",
           "test_file": {"name": "../../etc/x.py", "content": "assert True\n"}, "solution": CALC + "#\n"}
    task = create(root, FixedSandbox(), llm=ScriptedLLM(bad, bad))
    assert task.status is modify.TaskStatus.UNAVAILABLE and "name" in task.reason


def test_sandbox_down_makes_the_task_unavailable(tmp_path):
    root = make_workspace(tmp_path / "ws", {"calc.py": CALC})
    task = create(root, FixedSandbox(SandboxUnavailable("down")))
    assert task.status is modify.TaskStatus.UNAVAILABLE and "sandbox" in task.reason


def test_running_a_missing_task_is_404(tmp_path):
    with pytest.raises(IngestError) as error:
        modify.run_submission(tmp_path, "task-9", "x", FixedSandbox())
    assert error.value.status == 404


@pytest.mark.parametrize("path,content,marker", [
    ("src/util.js", "export const one = 1;\n", "export function spDouble"),
    ("lib/old.js", "module.exports = { one: 1 };\n", "module.exports.spDouble"),
    ("src/main/java/a/B.java", "package a;\n\npublic class B {\n}\n", "public static int spDouble"),
])
def test_fake_tasks_for_node_and_java_change_the_file(path, content, marker):
    from app.llm.fake import fake_modify_task

    task = fake_modify_task(path, content)
    assert marker in task["solution"] and task["solution"] != content
    assert modify.check_task(task, modify.language_for(path).test_name.pattern, content) is None


# ------------------------------------------------------------------ API

@pytest.fixture
def viva_client(tmp_path, monkeypatch):
    monkeypatch.setenv("WORKSPACE_DIR", str(tmp_path / "ws"))
    make_workspace(tmp_path / "ws", {"src/calc.py": CALC})
    from fastapi.testclient import TestClient

    from app.config import get_settings
    from app.main import app

    get_settings.cache_clear()
    with TestClient(app) as client:
        app.state.sandbox = LocalPythonSandbox(tmp_path)
        yield client


@pytest.mark.parametrize("path", ["/ai/v1/viva/questions", "/ai/v1/viva/grade", "/ai/v1/modify/task",
                                  "/ai/v1/modify/run"])
def test_every_viva_endpoint_needs_the_service_token(client, path):
    assert client.post(path).status_code == 401


def test_questions_endpoint_returns_snippets_and_cited_questions(viva_client):
    response = viva_client.post("/ai/v1/viva/questions", headers=HEADERS, json={
        "skill_name": "Python", "seed": "abc",
        "snippets": [{"evidence_id": 4, "repo_key": "repo-1", "file_path": "src/calc.py", "line_start": 1,
                      "line_end": 2}]})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["snippets"][0]["code"].startswith("def add")
    assert len(body["questions"]) == 3
    assert all(q["snippet_hash"] == body["snippets"][0]["snippet_hash"] for q in body["questions"])
    assert body["llm_calls"][0]["purpose"] == "viva_questions"


def test_questions_for_a_missing_workspace_are_a_problem(viva_client):
    response = viva_client.post("/ai/v1/viva/questions", headers=HEADERS, json={
        "skill_name": "Python", "seed": "abc",
        "snippets": [{"evidence_id": 4, "repo_key": "repo-9", "file_path": "a.py"}]})
    assert response.status_code == 409
    assert response.headers["content-type"] == "application/problem+json"


def test_grade_endpoint(viva_client):
    response = viva_client.post("/ai/v1/viva/grade", headers=HEADERS, json={
        "question": "Why?", "file_path": "a.py", "line_start": 1, "line_end": 2, "snippet": "x",
        "answer": "It adds both numbers and returns the sum to the caller."})
    assert response.status_code == 200
    assert response.json()["status"] == "GRADED" and response.json()["score"] == 1


def test_modify_task_then_run(viva_client):
    task = viva_client.post("/ai/v1/modify/task", headers=HEADERS, json={
        "task_key": "task-3", "skill_name": "Python", "repo_key": "repo-1", "file_path": "src/calc.py",
        "line_start": 1, "line_end": 2})
    assert task.status_code == 200, task.text
    assert task.json()["status"] == "READY"

    run = viva_client.post("/ai/v1/modify/run", headers=HEADERS, json={
        "task_key": "task-3", "content": CALC + "\ndef sp_double(v):\n    return v + v\n"})
    assert run.status_code == 200
    assert run.json()["passed"] is True
