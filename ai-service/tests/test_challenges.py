"""TaskBridge challenges (FR-TB-2, D50): generation checks, sandbox verification and attempts.

Every challenge in the fake LLM's bank is run for real on this machine: its tests must fail on
the starter and pass on the reference solution, the same rule the sandbox applies in production.
"""

import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from app.llm.fake import FakeLLMClient
from app.llm.fake_challenges import BANKS
from app.prompts import PromptRegistry
from app.taskbridge import challenges
from app.viva.sandbox import RunResult, SandboxUnavailable
from tests.conftest import TEST_TOKEN
from tests.test_viva import FixedSandbox, ScriptedLLM

HEADERS = {"X-Service-Token": TEST_TOKEN}
PROMPTS = PromptRegistry(Path(__file__).resolve().parents[1] / "prompts")
JDK_BIN = Path(r"C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot\bin")

# A minimal stand-in for the JUnit 5 API the bank uses, so Java challenges can run without the jar.
JUNIT_STUB = {
    "org/junit/jupiter/api/Test.java": """package org.junit.jupiter.api;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) public @interface Test {}
""",
    "org/junit/jupiter/api/Assertions.java": """package org.junit.jupiter.api;
import java.util.Objects;
public final class Assertions {
    public interface Executable { void execute() throws Throwable; }
    public static void assertEquals(Object expected, Object actual) {
        if (!Objects.equals(expected, actual)) throw new AssertionError(expected + " != " + actual);
    }
    public static void assertEquals(long expected, long actual) { if (expected != actual) throw new AssertionError(expected + " != " + actual); }
    public static void assertTrue(boolean value) { if (!value) throw new AssertionError("expected true"); }
    public static void assertFalse(boolean value) { if (value) throw new AssertionError("expected false"); }
    public static <T extends Throwable> T assertThrows(Class<T> type, Executable body) {
        try { body.execute(); } catch (Throwable t) { if (type.isInstance(t)) return type.cast(t); throw new AssertionError("wrong exception " + t); }
        throw new AssertionError("nothing thrown");
    }
}
""",
    "RunAll.java": """import java.lang.reflect.*;
public class RunAll {
    public static void main(String[] args) throws Exception {
        Class<?> c = Class.forName(args[0]);
        Constructor<?> k = c.getDeclaredConstructor(); k.setAccessible(true);
        int failed = 0;
        for (Method m : c.getDeclaredMethods()) {
            if (!m.isAnnotationPresent(org.junit.jupiter.api.Test.class)) continue;
            m.setAccessible(true);
            try { m.invoke(k.newInstance()); } catch (InvocationTargetException e) { failed++; System.out.println(m.getName() + ": " + e.getCause()); }
        }
        System.exit(failed == 0 ? 0 : 1);
    }
}
""",
}


class LocalSandbox:
    """Runs python (pytest), node (node --test) and java (javac + a JUnit stand-in) on this machine."""

    def __init__(self, tmp: Path):
        self.tmp = tmp
        self.runs = 0

    def run(self, language: str, files: dict[str, str]) -> RunResult:
        self.runs += 1
        work = self.tmp / f"run{self.runs}"
        for path, content in files.items():
            (work / path).parent.mkdir(parents=True, exist_ok=True)
            (work / path).write_text(content, encoding="utf-8")
        if language == "python":
            cmd = [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "test"]
            env = {"PYTHONPATH": str(work / "src"), "PYTHONDONTWRITEBYTECODE": "1", "SYSTEMROOT": "C:\\Windows",
                   "PATH": ""}
            done = subprocess.run(cmd, cwd=work, capture_output=True, text=True, timeout=60, env=env)
        elif language == "node":
            tests = sorted(str(p.relative_to(work)) for p in (work / "test").glob("*.test.mjs"))
            done = subprocess.run([shutil.which("node"), "--test", *tests], cwd=work, capture_output=True, text=True,
                                  timeout=60)
        else:
            return self._java(work)
        return RunResult("passed" if done.returncode == 0 else "failed", done.returncode, 1, done.stdout)

    @staticmethod
    def _java(work: Path) -> RunResult:
        for path, content in JUNIT_STUB.items():
            (work / "stub" / path).parent.mkdir(parents=True, exist_ok=True)
            (work / "stub" / path).write_text(content, encoding="utf-8")
        sources = [str(p) for p in work.rglob("*.java")]
        javac = subprocess.run([str(JDK_BIN / "javac"), "-nowarn", "-d", str(work / "classes"), *sources],
                               capture_output=True, text=True, timeout=120)
        if javac.returncode != 0:
            return RunResult("failed", javac.returncode, 1, javac.stderr)  # compile errors fail, as with JUnit
        test_class = next((work / "test").glob("*Test.java")).stem
        done = subprocess.run([str(JDK_BIN / "java"), "-cp", str(work / "classes"), "RunAll", test_class],
                              capture_output=True, text=True, timeout=60)
        return RunResult("passed" if done.returncode == 0 else "failed", done.returncode, 1, done.stdout)


def entries(language):
    return [pytest.param(language, i, id=f"{language}-{entry['title']}") for i, entry in enumerate(BANKS[language])]


def available(language):
    if language == "node":
        return shutil.which("node") is not None
    if language == "java":
        return (JDK_BIN / "javac.exe").exists() or (JDK_BIN / "javac").exists()
    return True


@pytest.mark.parametrize("language,index", entries("python") + entries("node") + entries("java"))
def test_every_fake_challenge_fails_on_the_starter_and_passes_on_the_reference(tmp_path, language, index):
    if not available(language):
        pytest.skip(f"{language} toolchain not installed here")
    data = BANKS[language][index]
    assert challenges.check_challenge(data, language) is None
    assert challenges.verify(LocalSandbox(tmp_path), language, data) is None


def test_fake_client_produces_a_ready_challenge_through_the_full_check(tmp_path):
    outcome = challenges.create_challenge("python", "Python", "python", "seed-1", FakeLLMClient(),
                                          PROMPTS.latest("challenge"), LocalSandbox(tmp_path))
    assert outcome.status is challenges.ChallengeStatus.READY
    assert outcome.tests and outcome.solution and outcome.starter
    assert outcome.calls[0].purpose == "challenge" and outcome.calls[0].schema_valid


def test_different_seeds_can_give_different_challenges():
    titles = {FakeLLMClient().complete_json(challenges.Purpose.CHALLENGE, PROMPTS.latest("challenge"), {
        "skill": "Python", "skill_code": "python", "seed": str(n), "runner_notes": challenges.NOTES["python"],
        "attempt": "1"}).data["title"] for n in range(12)}
    assert len(titles) > 1


VALID = BANKS["python"][0]


@pytest.mark.parametrize("change,problem", [
    ({"file_name": "../evil.py"}, "file name is not allowed"),
    ({"file_name": "Words.py"}, "file name is not allowed"),
    ({"test_file": {"name": "words_test.py", "content": "def test_x():\n    pass\n"}}, "test file name is not allowed"),
    ({"solution": VALID["starter"]}, "solution does not change the starter"),
    ({"title": ""}, "schema"),
])
def test_check_challenge_rejects_bad_output(change, problem):
    assert problem in challenges.check_challenge({**VALID, **change}, "python")


def test_java_challenges_must_use_the_default_package():
    data = {**BANKS["java"][0], "starter": "package x;\n" + BANKS["java"][0]["starter"]}
    assert challenges.check_challenge(data, "java") == "java files must use the default package"


def test_a_challenge_whose_tests_pass_on_the_starter_is_retried_then_rejected():
    passing = RunResult("passed", 0, 1, "")
    llm = ScriptedLLM(VALID, VALID)
    outcome = challenges.create_challenge("python", "Python", "python", "s", llm, PROMPTS.latest("challenge"),
                                          FixedSandbox(passing, passing))
    assert outcome.status is challenges.ChallengeStatus.REJECTED
    assert outcome.reason == "tests do not fail on the starter"
    assert llm.calls == 2 and all(not c.schema_valid for c in outcome.calls)


def test_a_failing_reference_is_rejected():
    llm = ScriptedLLM(VALID, VALID)
    failed = RunResult("failed", 1, 1, "")
    outcome = challenges.create_challenge("python", "Python", "python", "s", llm, PROMPTS.latest("challenge"),
                                          FixedSandbox(failed, failed, failed, RunResult("timeout", None, 1, "")))
    assert outcome.status is challenges.ChallengeStatus.REJECTED
    assert outcome.reason == "tests timeout on the reference solution"


def test_sandbox_down_rejects_without_retrying():
    llm = ScriptedLLM(VALID, VALID)
    outcome = challenges.create_challenge("python", "Python", "python", "s", llm, PROMPTS.latest("challenge"),
                                          FixedSandbox(SandboxUnavailable("down")))
    assert outcome.status is challenges.ChallengeStatus.REJECTED
    assert outcome.reason == "The test sandbox is unavailable."
    assert llm.calls == 1


# ------------------------------------------------------------------ API

@pytest.fixture
def tb_client(tmp_path, monkeypatch):
    monkeypatch.setenv("WORKSPACE_DIR", str(tmp_path / "ws"))
    from fastapi.testclient import TestClient

    from app.config import get_settings
    from app.main import app

    get_settings.cache_clear()
    with TestClient(app) as client:
        app.state.sandbox = LocalSandbox(tmp_path)
        yield client


@pytest.mark.parametrize("path", ["/ai/v1/challenges/generate", "/ai/v1/challenges/run"])
def test_challenge_endpoints_need_the_service_token(client, path):
    assert client.post(path).status_code == 401


def test_generate_then_attempt(tb_client):
    made = tb_client.post("/ai/v1/challenges/generate", headers=HEADERS, json={
        "language": "python", "skill_name": "SQL", "skill_code": "sql", "seed": "abc"})
    assert made.status_code == 200, made.text
    body = made.json()
    assert body["status"] == "READY" and body["llm_calls"][0]["purpose"] == "challenge"

    attempt = {"language": "python", "file_name": body["file_name"], "test_name": body["test_name"],
               "tests": body["tests"]}
    wrong = tb_client.post("/ai/v1/challenges/run", headers=HEADERS, json={**attempt, "content": body["starter"]})
    right = tb_client.post("/ai/v1/challenges/run", headers=HEADERS, json={**attempt, "content": body["solution"]})
    assert wrong.json()["passed"] is False and wrong.json()["summary"] == "Some hidden tests did not pass."
    assert right.json()["passed"] is True


def test_attempt_with_a_path_as_file_name_is_refused(tb_client):
    response = tb_client.post("/ai/v1/challenges/run", headers=HEADERS, json={
        "language": "python", "file_name": "../x.py", "content": "", "test_name": "test_x.py", "tests": "x = 1"})
    assert response.status_code == 400
    assert response.headers["content-type"] == "application/problem+json"
