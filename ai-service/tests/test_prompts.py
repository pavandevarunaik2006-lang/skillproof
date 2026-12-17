import hashlib

import pytest

from app.prompts import Prompt, PromptRegistry


def test_every_prompt_is_versioned_and_hashed(registry):
    for name in ("viva_questions", "viva_grade", "explain", "modify_task", "challenge"):
        prompt = registry.latest(name)
        assert prompt.version >= 1
        assert prompt.sha256 == hashlib.sha256(prompt.text.encode("utf-8")).hexdigest()


def test_latest_picks_highest_version(tmp_path):
    (tmp_path / "demo.v1.md").write_text("one", encoding="utf-8")
    (tmp_path / "demo.v2.md").write_text("two", encoding="utf-8")
    (tmp_path / "notes.txt").write_text("ignored", encoding="utf-8")

    registry = PromptRegistry(tmp_path)

    assert registry.latest("demo").text == "two"
    assert registry.get("demo", 1).text == "one"


def test_render_fills_placeholders():
    prompt = Prompt("p", 1, "Explain {{file_path}} lines {{line_start}}")

    assert prompt.render({"file_path": "a.py", "line_start": "3"}) == "Explain a.py lines 3"


def test_render_refuses_missing_variables():
    with pytest.raises(KeyError, match="answer"):
        Prompt("p", 1, "Grade {{answer}}").render({})


@pytest.mark.parametrize("name", ["viva_questions", "viva_grade", "explain", "modify_task", "challenge"])
def test_prompts_send_no_student_identity_fields(registry, name):
    text = registry.latest(name).text.lower()
    for field in ("{{name}}", "{{email}}", "{{usn}}", "{{student_name}}"):
        assert field not in text
