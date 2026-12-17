"""FakeLLMClient: deterministic, schema-valid output for tests and local demos without an API key.

Same inputs always give the same output, so tests and the demo flow are repeatable.
"""

import hashlib
import json
import re
from pathlib import PurePosixPath

from app.llm.client import LLMCallRecord, LLMClient, LLMResult, Purpose
from app.llm.fake_challenges import fake_challenge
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
        elif purpose is Purpose.MODIFY_TASK:
            data = fake_modify_task(variables["file_path"], variables["file_content"])
        elif purpose is Purpose.CHALLENGE:
            data = fake_challenge(_language_of(variables["runner_notes"]), variables["skill_code"], variables["seed"])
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
        """Three questions citing the snippet. The seed changes the wording, so sessions differ."""
        seed = variables.get("seed", "")
        digest = hashlib.sha256((seed + variables["snippet"]).encode("utf-8")).hexdigest()[:8]
        start, end = int(variables["line_start"]), int(variables["line_end"])
        middle = (start + end) // 2
        ranges = [(start, end), (start, middle), (middle, end)]
        topics = ["what this code does", "why it is written this way", "what would break if it changed"]
        offset = int(digest, 16) % len(topics)
        topics = topics[offset:] + topics[:offset]
        return {
            "questions": [
                {"text": f"[{digest}] Explain {topic} in {variables['file_path']}:{lo}-{hi}.",
                 "file_path": variables["file_path"], "line_start": lo, "line_end": hi}
                for topic, (lo, hi) in zip(topics, ranges)
            ]
        }


NL = "\n"


def fake_modify_task(file_path: str, content: str) -> dict:
    """A tiny, checkable change for each runner: add a function that doubles a number.

    The hidden test imports the student's file, so it fails until the function exists and
    passes once it does, as long as the file itself loads in the sandbox.
    """
    path = PurePosixPath(file_path)
    name, stem, suffix = path.name, path.stem, path.suffix.lower()
    base = content.rstrip(NL) + NL
    if suffix == ".py":
        return {
            "instruction": f"Add a function sp_double(value) to {name} that returns value multiplied by two. "
                           "Keep the existing code working.",
            "test_file": {"name": "test_sp_double.py",
                          "content": NL.join([f"from {stem} import sp_double", "", "",
                                              "def test_doubles():", "    assert sp_double(21) == 42", ""])},
            "solution": base + NL.join(["", "", "def sp_double(value):", "    return value * 2", ""]),
        }
    if suffix in {".js", ".mjs", ".cjs", ".ts"}:
        commonjs = "module.exports" in content or "require(" in content
        addition = (["", "module.exports.spDouble = function spDouble(value) {", "  return value * 2;", "};", ""]
                    if commonjs else ["", "export function spDouble(value) {", "  return value * 2;", "}", ""])
        return {
            "instruction": f"Export a function spDouble(value) from {name} that returns value multiplied by two. "
                           "Keep the existing exports working.",
            "test_file": {"name": "sp-double.test.mjs",
                          "content": NL.join(["import test from 'node:test';",
                                              "import assert from 'node:assert/strict';",
                                              f"import * as mod from '../src/{name}';", "",
                                              "test('doubles', () => {",
                                              "  const fn = mod.spDouble ?? mod.default?.spDouble;",
                                              "  assert.equal(fn(21), 42);", "});", ""])},
            "solution": base + NL.join(addition),
        }
    if suffix == ".java":
        package = re.search(r"^\s*package\s+([\w.]+)\s*;", content, re.MULTILINE)
        header = [f"package {package.group(1)};", ""] if package else []
        cut = base.rstrip().rfind("}")
        method = NL.join(["", "    public static int spDouble(int value) {", "        return value * 2;", "    }", ""])
        return {
            "instruction": f"Add a public static method spDouble(int value) to {stem} that returns value "
                           "multiplied by two. Keep the existing code working.",
            "test_file": {"name": f"{stem}SpDoubleTest.java",
                          "content": NL.join(header + [
                              "import static org.junit.jupiter.api.Assertions.assertEquals;", "",
                              "import org.junit.jupiter.api.Test;", "",
                              f"class {stem}SpDoubleTest {{", "    @Test", "    void doubles() {",
                              f"        assertEquals(42, {stem}.spDouble(21));", "    }", "}", ""])},
            "solution": base[:cut] + method + base[cut:] if cut > 0 else base,
        }
    return {"instruction": "No task for this file type.", "test_file": {"name": "x", "content": ""}, "solution": ""}


def _language_of(runner_notes: str) -> str:
    """The fake client only sees the rendered variables; the runner notes name the language."""
    if runner_notes.startswith("Java"):
        return "java"
    if runner_notes.startswith("Node"):
        return "node"
    return "python"


def _approx_tokens(text: str) -> int:
    return max(1, len(text) // 4)
