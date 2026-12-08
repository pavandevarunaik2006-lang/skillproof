import pytest

from app.config import Settings
from app.grading import check_grade
from app.llm.client import Purpose
from app.llm.factory import build_llm_client
from app.llm.fake import FakeLLMClient

SNIPPET_VARS = {
    "seed": "s1",
    "question": "Why does useEffect list userId as a dependency?",
    "skill": "React",
    "file_path": "src/hooks/useUser.ts",
    "line_start": "4",
    "line_end": "18",
    "snippet": "useEffect(() => { load(userId) }, [userId])",
}


def grade(answer: str, registry):
    variables = {**SNIPPET_VARS, "answer": answer}
    return FakeLLMClient().complete_json(Purpose.VIVA_GRADE, registry.latest("viva_grade"), variables)


@pytest.mark.parametrize(
    "answer, expected_score",
    [
        ("", 0),
        ("no idea", 0),
        ("It reloads the user.", 1),
        ("The effect reruns whenever userId changes, so the hook fetches the new user instead of showing stale data.", 2),
        (" ".join(["The dependency array tells React to rerun the effect when userId changes."] * 4), 3),
    ],
)
def test_fake_grader_is_schema_valid_and_quotes_the_answer(answer, expected_score, registry):
    result = grade(answer, registry)

    assert result.data["score"] == expected_score
    assert check_grade(result.data, answer).valid
    assert result.call.schema_valid is True
    assert result.call.prompt_hash == registry.latest("viva_grade").sha256


def test_fake_client_is_deterministic(registry):
    answer = "It reruns when userId changes. That avoids stale data."

    assert grade(answer, registry) == grade(answer, registry)


def test_fake_questions_cite_file_and_lines(registry):
    result = FakeLLMClient().complete_json(Purpose.VIVA_QUESTIONS, registry.latest("viva_questions"), SNIPPET_VARS)

    questions = result.data["questions"]
    assert 3 <= len(questions) <= 5
    start, end = int(SNIPPET_VARS["line_start"]), int(SNIPPET_VARS["line_end"])
    assert all(q["file_path"] == "src/hooks/useUser.ts" and start <= q["line_start"] <= q["line_end"] <= end
               for q in questions)


@pytest.mark.parametrize(
    "output, answer, reason",
    [
        ({"score": 2, "quote": "reruns when userId changes", "rationale": "ok"}, "It reruns when userId changes.", None),
        ({"score": 2, "quote": "reruns on every render", "rationale": "ok"}, "It reruns when userId changes.", "substring"),
        ({"score": 2, "quote": "", "rationale": "ok"}, "It reruns when userId changes.", "empty"),
        ({"score": 0, "quote": "", "rationale": "blank answer"}, "   ", None),
        ({"score": 4, "quote": "x", "rationale": "ok"}, "x", "schema"),
        ({"score": 2, "quote": "x"}, "x", "schema"),
        ({"score": 2, "quote": "x", "rationale": "ok", "verdict": "SUPPORTED"}, "x", "schema"),
        ("not an object", "x", "schema"),
    ],
)
def test_grade_check_enforces_schema_and_exact_quote(output, answer, reason):
    check = check_grade(output, answer)

    assert check.valid is (reason is None)
    if reason:
        assert reason in check.reason


def test_factory_builds_fake_and_rejects_unknown_provider():
    assert build_llm_client(Settings(ai_service_token="x" * 16)).name == "fake"
    with pytest.raises(ValueError, match="no adapter"):
        build_llm_client(Settings(ai_service_token="x" * 16, llm_provider="mystery"))
