"""The LLM adapter interface.

The LLM only (1) generates viva questions and modify tasks, (2) grades one answer against a
rubric and (3) rephrases stored facts. It never sees or outputs a verdict (principle 1).
Every call returns an LLMCallRecord; the backend stores it in llm_calls (D7).
"""

from abc import ABC, abstractmethod
from enum import StrEnum
from typing import Any

from pydantic import BaseModel

from app.prompts import Prompt


class Purpose(StrEnum):
    VIVA_QUESTIONS = "viva_questions"
    VIVA_GRADE = "viva_grade"
    EXPLAIN = "explain"
    MODIFY_TASK = "modify_task"
    CHALLENGE = "challenge"


class LLMCallRecord(BaseModel):
    """One row for the backend's llm_calls table. Never contains student identity."""

    purpose: Purpose
    model: str
    prompt_hash: str
    input_tokens: int
    output_tokens: int
    latency_ms: int
    schema_valid: bool


class LLMResult(BaseModel):
    data: dict[str, Any]
    call: LLMCallRecord


class LLMClient(ABC):
    """Implement this for a real provider; choose it with LLM_PROVIDER."""

    name: str

    @abstractmethod
    def complete_json(self, purpose: Purpose, prompt: Prompt, variables: dict[str, str]) -> LLMResult:
        """Render the prompt, call the model at temperature 0 and return parsed JSON.

        Implementations must not retry or repair output silently: schema validation and the
        single retry (FR-CV-3) happen in the caller, so every attempt is logged.
        """
