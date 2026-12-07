"""Checks on grader output (principle 7, FR-CV-3).

A grade is accepted only if it matches the JSON schema AND its quote is an exact
substring of the student's answer. Anything else is rejected and flagged (rule F3).
"""

import json
from dataclasses import dataclass
from pathlib import Path

from jsonschema import Draft202012Validator

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "prompts" / "schemas" / "viva_grade.schema.json"
_VALIDATOR = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))


@dataclass(frozen=True)
class GradeCheck:
    valid: bool
    reason: str | None = None


def check_grade(output: object, answer: str) -> GradeCheck:
    errors = sorted(_VALIDATOR.iter_errors(output), key=lambda e: list(e.path))
    if errors:
        return GradeCheck(False, f"schema: {errors[0].message}")
    quote = output["quote"]  # type: ignore[index]
    if not quote.strip() and answer.strip():
        return GradeCheck(False, "quote is empty but the answer is not")
    if quote not in answer:
        return GradeCheck(False, "quote is not an exact substring of the answer")
    return GradeCheck(True)
