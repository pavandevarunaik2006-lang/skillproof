"""Grading one viva answer (FR-CV-3).

The grade is accepted only if it matches the JSON schema and its quote is an exact
substring of the answer (app/grading.py). An invalid grade is retried once; if the retry
is also invalid, or the LLM cannot be reached, the answer is FLAGGED for faculty instead
of being given a score (rule F3, NFR-9). The LLM never sees a verdict.
"""

import logging
from dataclasses import dataclass, field
from enum import StrEnum

from app.grading import check_grade
from app.llm.client import LLMCallRecord, LLMClient, Purpose
from app.prompts import Prompt

log = logging.getLogger(__name__)
ATTEMPTS = 2  # the first try plus one retry


class GradeStatus(StrEnum):
    GRADED = "GRADED"
    FLAGGED = "FLAGGED"


@dataclass(frozen=True)
class GradeOutcome:
    status: GradeStatus
    score: int | None
    quote: str | None
    rationale: str | None
    reason: str | None = None
    calls: list[LLMCallRecord] = field(default_factory=list)


def grade_answer(llm: LLMClient, prompt: Prompt, question: str, file_path: str, line_start: int, line_end: int,
                 snippet: str, answer: str) -> GradeOutcome:
    if not answer.strip():
        # Nothing to judge: no LLM call, and the rubric's 0 applies.
        return GradeOutcome(GradeStatus.GRADED, 0, "", "No answer was given.")

    variables = {"question": question, "file_path": file_path, "line_start": str(line_start),
                 "line_end": str(line_end), "snippet": snippet, "answer": answer}
    calls: list[LLMCallRecord] = []
    reason = None
    for _ in range(ATTEMPTS):
        try:
            result = llm.complete_json(Purpose.VIVA_GRADE, prompt, variables)
        except Exception as error:  # provider down or bad JSON: degrade to review, never guess
            log.warning("Grading call failed: %s", error)
            reason = "The grading service could not be reached."
            continue
        check = check_grade(result.data, answer)
        calls.append(result.call if check.valid else result.call.model_copy(update={"schema_valid": False}))
        if check.valid:
            data = result.data
            return GradeOutcome(GradeStatus.GRADED, data["score"], data["quote"], data["rationale"], calls=calls)
        reason = check.reason
    return GradeOutcome(GradeStatus.FLAGGED, None, None, None, reason=reason, calls=calls)
