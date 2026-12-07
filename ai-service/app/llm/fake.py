"""FakeLLMClient: deterministic, schema-valid output for tests and local demos without an API key.

Same inputs always give the same output, so tests and the demo flow are repeatable.
"""

import hashlib
import json
import re

from app.llm.client import LLMCallRecord, LLMClient, LLMResult, Purpose
from app.prompts import Prompt


class FakeLLMClient(LLMClient):
    name = "fake"

    def __init__(self, model: str = "fake-deterministic-v1"):
        self.model = model

    def complete_json(self, purpose: Purpose, prompt: Prompt, variables: dict[str, str]) -> LLMResult:
        rendered = prompt.render(variables)
        if purpose is Purpose.VIVA_GRADE:
            data = self._grade(variables["answer"])
        elif purpose is Purpose.VIVA_QUESTIONS:
            data = self._questions(variables)
        elif purpose is Purpose.EXPLAIN:
            data = {"explanation": "Based only on the stored matches: " + variables["facts"]}
        else:
            raise ValueError(f"Unsupported purpose {purpose}")

        output = json.dumps(data)
        call = LLMCallRecord(
            purpose=purpose,
            model=self.model,
            prompt_hash=prompt.sha256,
            input_tokens=_approx_tokens(rendered),
            output_tokens=_approx_tokens(output),
            latency_ms=0,
            schema_valid=True,
        )
        return LLMResult(data=data, call=call)

    @staticmethod
    def _grade(answer: str) -> dict:
        """Scores by answer length (a stand-in, not a real rubric) and quotes the first sentence verbatim."""
        stripped = answer.strip()
        first_sentence = re.split(r"(?<=[.!?])\s", stripped, maxsplit=1)[0] if stripped else ""
        words = len(stripped.split())
        score = 0 if words < 3 else 1 if words < 12 else 2 if words < 40 else 3
        return {
            "score": score,
            "quote": first_sentence,
            "rationale": f"Fake grader: {words} words; score is based on length only.",
        }

    @staticmethod
    def _questions(variables: dict[str, str]) -> dict:
        digest = hashlib.sha256(variables["snippet"].encode("utf-8")).hexdigest()[:8]
        ref = f"{variables['file_path']}:{variables['line_start']}-{variables['line_end']}"
        topics = ["what this code does", "why it is written this way", "what would break if it changed"]
        return {
            "questions": [
                {"text": f"[{digest}] Explain {topic} in {ref}.", "file_path": variables["file_path"],
                 "line_start": int(variables["line_start"]), "line_end": int(variables["line_end"])}
                for topic in topics
            ]
        }


def _approx_tokens(text: str) -> int:
    return max(1, len(text) // 4)
