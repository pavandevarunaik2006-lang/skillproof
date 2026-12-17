"""TaskBridge practice challenges (FR-TB-2, D50).

The LLM proposes a statement, a starter file, hidden tests and a reference solution. A
challenge is returned as READY only if, in the sandbox, the tests FAIL on the starter and
PASS on the reference; otherwise it is retried once and then REJECTED. Only READY challenges
are ever shown to students. Challenges are practice and never affect a verdict.

Nothing about a student goes into a challenge: the input is a skill code and a language.
"""

import json
import re
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path

from jsonschema import Draft202012Validator

from app.llm.client import LLMCallRecord, LLMClient, Purpose
from app.prompts import Prompt
from app.viva.languages import JAVA, NODE, PYTHON, Language, sandbox_files
from app.viva.modify import OUTPUT_TAIL, SUMMARIES
from app.viva.sandbox import Sandbox, SandboxUnavailable

SCHEMA_PATH = Path(__file__).resolve().parents[2] / "prompts" / "schemas" / "challenge.schema.json"
_VALIDATOR = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))
ATTEMPTS = 2

LANGUAGES: dict[str, Language] = {"python": PYTHON, "node": NODE, "java": JAVA}
# The student's file: a plain name in the default package (Java) or the work folder.
FILE_NAME = {
    "python": re.compile(r"^[a-z][a-z0-9_]{0,40}\.py$"),
    "node": re.compile(r"^[a-z][a-z0-9-]{0,40}\.mjs$"),
    "java": re.compile(r"^[A-Z][A-Za-z0-9]{0,40}\.java$"),
}
NOTES = {
    "python": "Python 3.11 with pytest. The student's file (file_name, e.g. stack.py) is importable by its module "
              "name. Name the test file test_<something>.py.",
    "node": "Node.js 22 with the built-in node:test runner and node:assert/strict. The test file is in test/ and the "
            "student's file (file_name, e.g. group.mjs, an ES module) is at ../src/<file_name>. Name the test file "
            "<something>.test.mjs.",
    "java": "Java 21 with JUnit 5 (org.junit.jupiter.api). The student's file (file_name, e.g. Stack.java) holds one "
            "public class in the default package (no package line); the test class is also in the default package. "
            "Only the JDK and JUnit are available. Name the test file <ClassName>Test.java.",
}
JAVA_PACKAGE = re.compile(r"^\s*package\s", re.MULTILINE)


class ChallengeStatus(StrEnum):
    READY = "READY"
    REJECTED = "REJECTED"


@dataclass(frozen=True)
class ChallengeOutcome:
    status: ChallengeStatus
    title: str | None = None
    statement: str | None = None
    file_name: str | None = None
    starter: str | None = None
    test_name: str | None = None
    tests: str | None = None
    solution: str | None = None
    reason: str | None = None
    calls: list[LLMCallRecord] = field(default_factory=list)


@dataclass(frozen=True)
class AttemptResult:
    status: str
    passed: bool
    summary: str
    output: str


def create_challenge(language: str, skill: str, skill_code: str, seed: str, llm: LLMClient, prompt: Prompt,
                     sandbox: Sandbox) -> ChallengeOutcome:
    notes = NOTES[language]
    calls: list[LLMCallRecord] = []
    reason = "No usable challenge was produced."
    for attempt in range(1, ATTEMPTS + 1):
        result = llm.complete_json(Purpose.CHALLENGE, prompt, {
            "skill": skill, "skill_code": skill_code, "seed": seed, "runner_notes": notes, "attempt": str(attempt)})
        problem = check_challenge(result.data, language)
        if problem is None:
            try:
                problem = verify(sandbox, language, result.data)
            except SandboxUnavailable:
                calls.append(result.call)
                return ChallengeOutcome(ChallengeStatus.REJECTED, reason="The test sandbox is unavailable.",
                                        calls=calls)
        calls.append(result.call if problem is None else result.call.model_copy(update={"schema_valid": False}))
        if problem is None:
            data = result.data
            return ChallengeOutcome(ChallengeStatus.READY, data["title"].strip(), data["statement"].strip(),
                                    data["file_name"], data["starter"], data["test_file"]["name"],
                                    data["test_file"]["content"], data["solution"], calls=calls)
        reason = problem
    return ChallengeOutcome(ChallengeStatus.REJECTED, reason=reason, calls=calls)


def check_challenge(data: object, language: str) -> str | None:
    if not isinstance(data, dict):
        return "output is not a JSON object"
    errors = list(_VALIDATOR.iter_errors(data))
    if errors:
        return f"schema: {errors[0].message}"
    if not FILE_NAME[language].match(data["file_name"]):
        return "file name is not allowed"
    if not LANGUAGES[language].test_name.match(data["test_file"]["name"]):
        return "test file name is not allowed"
    if language == "java" and (JAVA_PACKAGE.search(data["starter"]) or JAVA_PACKAGE.search(data["solution"])):
        return "java files must use the default package"
    if data["solution"].strip() == data["starter"].strip():
        return "solution does not change the starter"
    return None


def verify(sandbox: Sandbox, language: str, data: dict) -> str | None:
    """None when the hidden tests fail on the starter and pass on the reference solution."""
    test = data["test_file"]
    before = sandbox.run(language, sandbox_files(data["file_name"], data["starter"], test["name"], test["content"]))
    if before.status != "failed":
        return "tests do not fail on the starter" if before.passed else f"tests {before.status} on the starter"
    after = sandbox.run(language, sandbox_files(data["file_name"], data["solution"], test["name"], test["content"]))
    if not after.passed:
        return f"tests {after.status} on the reference solution"
    return None


def run_attempt(language: str, file_name: str, content: str, test_name: str, tests: str,
                sandbox: Sandbox) -> AttemptResult:
    """Runs a student's practice attempt against the stored hidden tests. Raises SandboxUnavailable."""
    result = sandbox.run(language, sandbox_files(file_name, content, test_name, tests))
    return AttemptResult(result.status, result.passed, SUMMARIES.get(result.status, SUMMARIES["error"]),
                         result.output[-OUTPUT_TAIL:])
