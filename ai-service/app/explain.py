"""Fact-only explanation of a claim's evidence (FR-CC-4).

The LLM may only rephrase the stored matches. Its paragraph is accepted when it is valid
JSON with an "explanation" string and every rule ID and file path it cites is one of the
given matches. Otherwise the deterministic template below is used instead, so a student
never sees an invented fact. With no matches the LLM is not called at all.
"""

import re
from dataclasses import dataclass

from app.llm.client import LLMCallRecord, LLMClient, Purpose
from app.prompts import Prompt

RULE_ID = re.compile(r"\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b")
FILE_PATH = re.compile(r"(?<![\w/.-])(?:[\w.-]+/)*[\w-]+\.[A-Za-z][A-Za-z0-9]{0,5}\b")
NO_EVIDENCE = ("No evidence found for this skill in the selected repositories or documents. "
               "This is not a judgement that the claim is false; add a repository or document that shows it.")


@dataclass(frozen=True)
class Fact:
    rule_id: str
    file_path: str
    line_start: int | None
    line_end: int | None
    level: int

    def describe(self) -> str:
        where = self.file_path
        if self.line_start is not None:
            where += f" lines {self.line_start}-{self.line_end or self.line_start}"
        return f"{self.rule_id} (level {self.level}) in {where}"


@dataclass(frozen=True)
class Explanation:
    text: str
    used_fallback: bool
    call: LLMCallRecord | None
    rejected_reason: str | None = None


def explain(skill_name: str, facts: list[Fact], llm: LLMClient, prompt: Prompt) -> Explanation:
    if not facts:
        return Explanation(NO_EVIDENCE, used_fallback=False, call=None)

    fact_lines = "\n".join(f"- {f.describe()}" for f in facts)
    result = llm.complete_json(Purpose.EXPLAIN, prompt, {"facts": f"Skill: {skill_name}\n{fact_lines}"})
    problem = check_explanation(result.data, facts)
    if problem is None:
        return Explanation(result.data["explanation"].strip(), used_fallback=False, call=result.call)
    call = result.call.model_copy(update={"schema_valid": False})
    return Explanation(template(skill_name, facts), used_fallback=True, call=call, rejected_reason=problem)


def check_explanation(data: object, facts: list[Fact]) -> str | None:
    """None if the explanation only cites known rule IDs and files; otherwise the reason."""
    if not isinstance(data, dict) or not isinstance(data.get("explanation"), str) or not data["explanation"].strip():
        return "missing explanation text"
    text = data["explanation"]
    known_rules = {f.rule_id for f in facts}
    known_files = {f.file_path for f in facts} | {f.file_path.rsplit("/", 1)[-1] for f in facts}
    unknown_rules = set(RULE_ID.findall(text)) - known_rules
    if unknown_rules:
        return f"cites unknown rule IDs {sorted(unknown_rules)}"
    unknown_files = {p for p in FILE_PATH.findall(text) if p not in known_files}
    if unknown_files:
        return f"cites unknown files {sorted(unknown_files)}"
    return None


def template(skill_name: str, facts: list[Fact]) -> str:
    """Plain wording of the facts, used when the LLM output is rejected."""
    strongest = max(f.level for f in facts)
    listed = "; ".join(f.describe() for f in facts[:5])
    more = f" and {len(facts) - 5} more" if len(facts) > 5 else ""
    return (f"ClaimCheck found {len(facts)} match(es) for {skill_name}, the strongest at level {strongest}: "
            f"{listed}{more}.")
