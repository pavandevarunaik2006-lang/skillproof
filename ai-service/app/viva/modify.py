"""Modify tasks (FR-CV-4): one change request per viva, checked by hidden tests in the sandbox.

The LLM proposes an instruction, a test file and a reference solution. The task is used only
if, in the sandbox, the tests FAIL on the student's current file and PASS on the reference
solution; otherwise it is retried once and then marked unavailable, which never counts
against the student. The tests stay in the AI service's workspace: the student never sees them.
"""

import difflib
import json
import re
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path

from jsonschema import Draft202012Validator

from app.ingest.repos import IngestError, remove_workspace, workspace
from app.llm.client import LLMCallRecord, LLMClient, Purpose
from app.prompts import Prompt
from app.viva.languages import language_for, runner_notes, sandbox_files
from app.viva.sandbox import Sandbox, SandboxUnavailable
from app.viva.snippets import read_lines, safe_file

SCHEMA_PATH = Path(__file__).resolve().parents[2] / "prompts" / "schemas" / "modify_task.schema.json"
_VALIDATOR = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))
MAX_FILE_LINES = 400
MAX_FILE_BYTES = 40_000
ATTEMPTS = 2
OUTPUT_TAIL = 4000

SUMMARIES = {
    "passed": "All hidden tests passed.",
    "failed": "Some hidden tests did not pass.",
    "timeout": "The tests did not finish within the time limit.",
    "error": "The tests could not be run.",
}


class TaskStatus(StrEnum):
    READY = "READY"
    UNAVAILABLE = "UNAVAILABLE"


@dataclass(frozen=True)
class TaskOutcome:
    status: TaskStatus
    file_path: str
    instruction: str | None = None
    original: str | None = None
    reason: str | None = None
    calls: list[LLMCallRecord] = field(default_factory=list)


@dataclass(frozen=True)
class Submission:
    status: str
    passed: bool
    summary: str
    output: str
    patch: str
    log_ref: str


def create_task(root: Path, task_key: str, repo_key: str, file_path: str, line_start: int, line_end: int,
                skill: str, llm: LLMClient, prompt: Prompt, sandbox: Sandbox) -> TaskOutcome:
    language = language_for(file_path)
    if language is None:
        return TaskOutcome(TaskStatus.UNAVAILABLE, file_path, reason="This file type has no test runner yet.")
    lines = read_lines(safe_file(root, repo_key, file_path))
    original = "\n".join(lines) + "\n"
    if len(lines) > MAX_FILE_LINES or len(original.encode("utf-8")) > MAX_FILE_BYTES:
        return TaskOutcome(TaskStatus.UNAVAILABLE, file_path, reason="The file is too long for a modify task.")

    calls: list[LLMCallRecord] = []
    reason = "No usable task was produced."
    for attempt in range(1, ATTEMPTS + 1):
        result = llm.complete_json(Purpose.MODIFY_TASK, prompt, {
            "skill": skill, "file_path": file_path, "line_start": str(line_start), "line_end": str(line_end),
            "file_content": original, "runner_notes": runner_notes(language, file_path, original),
            "attempt": str(attempt)})
        problem = check_task(result.data, language.test_name.pattern, original)
        if problem is None:
            data = result.data
            try:
                problem = verify(sandbox, language.name, file_path, original, data)
            except SandboxUnavailable:
                calls.append(result.call)
                return TaskOutcome(TaskStatus.UNAVAILABLE, file_path, reason="The test sandbox is unavailable.",
                                   calls=calls)
        calls.append(result.call if problem is None else result.call.model_copy(update={"schema_valid": False}))
        if problem is None:
            save_bundle(root, task_key, language.name, file_path, original, data)
            return TaskOutcome(TaskStatus.READY, file_path, data["instruction"].strip(), original, calls=calls)
        reason = problem
    return TaskOutcome(TaskStatus.UNAVAILABLE, file_path, reason=reason, calls=calls)


def check_task(data: object, test_name_pattern: str, original: str) -> str | None:
    if not isinstance(data, dict):
        return "output is not a JSON object"
    errors = list(_VALIDATOR.iter_errors(data))
    if errors:
        return f"schema: {errors[0].message}"
    if not re.match(test_name_pattern, data["test_file"]["name"]):
        return "test file name is not allowed"
    if data["solution"].strip() == original.strip():
        return "solution does not change the file"
    return None


def verify(sandbox: Sandbox, language: str, file_path: str, original: str, data: dict) -> str | None:
    """None when the hidden tests fail on the current file and pass on the reference solution."""
    test = data["test_file"]
    before = sandbox.run(language, sandbox_files(file_path, original, test["name"], test["content"]))
    if before.status != "failed":
        return "tests do not fail on the current file" if before.passed else f"tests {before.status} on the current file"
    after = sandbox.run(language, sandbox_files(file_path, data["solution"], test["name"], test["content"]))
    if not after.passed:
        return f"tests {after.status} on the reference solution"
    return None


def save_bundle(root: Path, task_key: str, language: str, file_path: str, original: str, data: dict) -> None:
    remove_workspace(root, task_key)
    folder = workspace(root, task_key)
    (folder / "runs").mkdir(parents=True)
    meta = {"language": language, "file_path": file_path, "test_name": data["test_file"]["name"],
            "instruction": data["instruction"]}
    (folder / "task.json").write_text(json.dumps(meta), encoding="utf-8")
    (folder / "test.txt").write_text(data["test_file"]["content"], encoding="utf-8")
    (folder / "original.txt").write_text(original, encoding="utf-8")
    (folder / "solution.txt").write_text(data["solution"], encoding="utf-8")


def run_submission(root: Path, task_key: str, content: str, sandbox: Sandbox) -> Submission:
    folder = workspace(root, task_key)
    if not (folder / "task.json").exists():
        raise IngestError(404, "task-missing", "This modify task no longer exists.")
    meta = json.loads((folder / "task.json").read_text(encoding="utf-8"))
    test = (folder / "test.txt").read_text(encoding="utf-8")
    original = (folder / "original.txt").read_text(encoding="utf-8")
    try:
        result = sandbox.run(meta["language"], sandbox_files(meta["file_path"], content, meta["test_name"], test))
    except SandboxUnavailable as error:
        raise IngestError(503, "sandbox-unavailable", "The test sandbox is unavailable. Try again later.") from error

    runs = folder / "runs"
    log_name = f"run-{len(list(runs.glob('run-*.log'))) + 1}.log"
    (runs / log_name).write_text(result.output, encoding="utf-8")
    patch = "".join(difflib.unified_diff(original.splitlines(keepends=True), content.splitlines(keepends=True),
                                         fromfile=f"a/{meta['file_path']}", tofile=f"b/{meta['file_path']}"))
    return Submission(result.status, result.passed, SUMMARIES.get(result.status, SUMMARIES["error"]),
                      result.output[-OUTPUT_TAIL:], patch, f"{task_key}/runs/{log_name}")
