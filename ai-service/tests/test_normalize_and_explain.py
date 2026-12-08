"""Claim normalisation (FR-CC-1) and fact-only explanations (FR-CC-4)."""

import pytest

from app.explain import NO_EVIDENCE, Fact, check_explanation, explain, template
from app.llm.client import LLMCallRecord, LLMClient, LLMResult, Purpose
from app.llm.fake import FakeLLMClient
from app.normalize import SkillEntry, normalize

SKILLS = [
    SkillEntry("java", "Java"),
    SkillEntry("javascript", "JavaScript", ("js", "ecmascript")),
    SkillEntry("react", "React", ("reactjs", "react.js")),
    SkillEntry("react-hooks", "React Hooks", ("hooks",)),
    SkillEntry("spring-boot", "Spring Boot", ("springboot",)),
    SkillEntry("python", "Python", ("py",)),
    SkillEntry("sql", "SQL", ("structured query language",)),
    SkillEntry("mysql", "MySQL"),
    SkillEntry("cpp", "C++", ("c plus plus",)),
    SkillEntry("machine-learning", "Machine Learning", ("ml",)),
]


@pytest.mark.parametrize("text,best,confident", [
    ("Java", "java", True),
    ("  REACT.JS ", "react", True),
    ("reactjs", "react", True),
    ("springboot", "spring-boot", True),
    ("Spring-Boot framework", "spring-boot", True),
    ("Pyton", "python", False),  # a typo still ranks first, but the student must confirm
    ("ML", "machine-learning", True),
    ("c++", "cpp", True),
    ("mysql database", "mysql", True),
    ("React hooks", "react-hooks", True),
])
def test_normalize_finds_the_intended_skill(text, best, confident):
    candidates, is_confident = normalize(text, SKILLS)

    assert candidates[0].code == best
    assert is_confident is confident


def test_exact_matches_score_one():
    candidates, _ = normalize("JavaScript", SKILLS)

    assert (candidates[0].code, candidates[0].score) == ("javascript", 1.0)


def test_unrelated_text_is_not_confident():
    candidates, confident = normalize("underwater basket weaving", SKILLS)

    assert confident is False
    assert all(c.score < 0.5 for c in candidates)


@pytest.mark.parametrize("text", ["", "   ", "!!!"])
def test_empty_text_gives_no_candidates(text):
    assert normalize(text, SKILLS) == ([], False)


def test_at_most_three_candidates_best_first():
    candidates, _ = normalize("java script", SKILLS)

    assert len(candidates) <= 3
    assert [c.score for c in candidates] == sorted((c.score for c in candidates), reverse=True)


FACTS = [Fact("TX-ANNOTATION", "src/OrderService.java", 3, 3, 3), Fact("SQL-JOIN", "db/report.sql", 2, 4, 3)]


class ScriptedLLM(LLMClient):
    name = "scripted"

    def __init__(self, data):
        self.data = data

    def complete_json(self, purpose, prompt, variables):
        return LLMResult(data=self.data, call=LLMCallRecord(
            purpose=purpose, model="scripted", prompt_hash=prompt.sha256, input_tokens=1, output_tokens=1,
            latency_ms=0, schema_valid=True))


def test_no_facts_means_no_llm_call_and_a_neutral_message(registry):
    result = explain("Java", [], ScriptedLLM({}), registry.latest("explain"))

    assert result.call is None and result.text == NO_EVIDENCE
    assert "false" in NO_EVIDENCE and "not a judgement" in NO_EVIDENCE


def test_fake_llm_explanation_is_accepted(registry):
    result = explain("Transactions", FACTS, FakeLLMClient(), registry.latest("explain"))

    assert result.used_fallback is False
    assert "TX-ANNOTATION" in result.text
    assert result.call.purpose is Purpose.EXPLAIN and result.call.schema_valid


@pytest.mark.parametrize("data,reason_part", [
    ({"explanation": "Uses TX-ANNOTATION in src/OrderService.java and SQL-JOIN in report.sql."}, None),
    ({"explanation": "Uses TX-ANNOTATION and also JPA-ENTITY."}, "unknown rule IDs"),
    ({"explanation": "See src/Other.java for TX-ANNOTATION."}, "unknown files"),
    ({"explanation": "   "}, "missing explanation"),
    ({"text": "wrong key"}, "missing explanation"),
    ("not a dict", "missing explanation"),
    ({"explanation": "Version 3.5 is used, per TX-ANNOTATION."}, None),
])
def test_check_explanation(data, reason_part):
    reason = check_explanation(data, FACTS)

    if reason_part is None:
        assert reason is None
    else:
        assert reason_part in reason


def test_invented_facts_fall_back_to_the_template(registry):
    llm = ScriptedLLM({"explanation": "The student clearly mastered JPA-ENTITY in Main.java."})

    result = explain("Transactions", FACTS, llm, registry.latest("explain"))

    assert result.used_fallback is True
    assert result.text == template("Transactions", FACTS)
    assert result.call.schema_valid is False  # logged as a rejected output
    assert "JPA-ENTITY" in result.rejected_reason


def test_template_lists_at_most_five_facts():
    facts = [Fact(f"RULE-{i}", f"f{i}.py", i, i, 2) for i in range(1, 8)]

    text = template("Python", facts)

    assert "7 match(es)" in text and "and 2 more" in text and "RULE-6" not in text
