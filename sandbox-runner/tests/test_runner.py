"""The /run endpoint with a fake Docker client: limits, layout, timeouts and clean-up (NFR-5)."""

import io
import tarfile

import docker.errors
import pytest
from fastapi.testclient import TestClient

from app.main import app, get_docker
from app.runner import RUNNERS, SourceFile, archive

TOKEN = "sandbox-token-0123456789"
HEADERS = {"X-Service-Token": TOKEN}
FILES = [{"path": "src/calc.py", "content": "x = 1\n"}, {"path": "test/test_calc.py", "content": "def test(): pass\n"}]


class FakeContainer:
    def __init__(self, exit_code=0, hang=False, logs=b"1 passed\n"):
        self.exit_code, self.hang, self._logs = exit_code, hang, logs
        self.archives, self.events = [], []

    def put_archive(self, path, data):
        self.archives.append((path, data))

    def start(self):
        self.events.append("start")

    def wait(self, timeout):
        self.events.append(f"wait {timeout}")
        if self.hang:
            raise TimeoutError("read timed out")
        return {"StatusCode": self.exit_code}

    def kill(self):
        self.events.append("kill")

    def logs(self, stdout, stderr):
        return self._logs

    def remove(self, force, v):
        self.events.append(f"remove force={force} v={v}")


class FakeDocker:
    def __init__(self, container=None, error=None):
        self.container, self.error, self.created = container or FakeContainer(), error, None
        self.containers = self

    def create(self, image, **kwargs):
        if self.error:
            raise self.error
        self.created = {"image": image, **kwargs}
        return self.container


@pytest.fixture
def run(monkeypatch):
    monkeypatch.setenv("SANDBOX_RUNNER_TOKEN", TOKEN)
    client = TestClient(app)

    def call(fake, body=None):
        app.dependency_overrides[get_docker] = lambda: fake
        try:
            return client.post("/run", headers=HEADERS, json=body or {"language": "python", "files": FILES})
        finally:
            app.dependency_overrides.clear()

    return call


def test_container_gets_every_limit_and_a_fixed_command(run):
    fake = FakeDocker()

    response = run(fake)

    assert response.status_code == 200, response.text
    assert response.json()["status"] == "passed"
    created = fake.created
    assert created["image"] == "skillproof-runner-python:1"
    assert created["network_mode"] == "none"
    assert created["mem_limit"] == created["memswap_limit"] == "512m"
    assert created["nano_cpus"] == 1_000_000_000
    assert created["read_only"] is True and created["cap_drop"] == ["ALL"]
    assert created["security_opt"] == ["no-new-privileges"]
    assert created["user"] == "10001:10001"
    assert created["command"] == ["sh", "-c", RUNNERS["python"].command]
    assert fake.container.events == ["start", "wait 30", "remove force=True v=True"]


def test_files_are_copied_into_work_owned_by_the_runner_user(run):
    fake = FakeDocker()
    run(fake)

    path, data = fake.container.archives[0]
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        members = {m.name: m for m in tar.getmembers()}
        assert path == "/work"
        assert set(members) == {"src", "test", "src/calc.py", "test/test_calc.py"}
        assert all(m.uid == 10001 for m in members.values())
        assert tar.extractfile("src/calc.py").read() == b"x = 1\n"


def test_failing_tests_are_a_result_not_an_error(run):
    response = run(FakeDocker(FakeContainer(exit_code=1, logs=b"1 failed")))
    assert response.json() == {"status": "failed", "exit_code": 1, "duration_ms": response.json()["duration_ms"],
                               "output": "1 failed"}


def test_a_hanging_run_is_killed_and_removed(run):
    fake = FakeDocker(FakeContainer(hang=True, logs=b"partial"))

    body = run(fake).json()

    assert body["status"] == "timeout" and body["exit_code"] is None
    assert "stopped after 30 seconds" in body["output"]
    assert fake.container.events == ["start", "wait 30", "kill", "remove force=True v=True"]


def test_output_is_capped(run):
    body = run(FakeDocker(FakeContainer(logs=b"x" * 50_000))).json()
    assert len(body["output"]) == 20_000


@pytest.mark.parametrize("error", [docker.errors.ImageNotFound("no image"), docker.errors.APIError("daemon")])
def test_missing_image_or_daemon_error_is_503(run, error):
    assert run(FakeDocker(error=error)).status_code == 503


@pytest.mark.parametrize("files", [
    [{"path": "../etc/passwd", "content": "x"}, FILES[1]],
    [{"path": "src/a/b.py", "content": "x"}, FILES[1]],
    [{"path": "/abs.py", "content": "x"}, FILES[1]],
    [FILES[0], {"path": "src/other.py", "content": "x"}],      # no test file
    [FILES[0], FILES[1], FILES[1]],                             # duplicate path
    [{"path": "src/big.py", "content": "x" * 1_000_001}, FILES[1]],
])
def test_bad_bundles_are_refused_before_docker_is_touched(run, files):
    fake = FakeDocker()
    assert run(fake, {"language": "python", "files": files}).status_code == 422
    assert fake.created is None


def test_unknown_language_is_refused(run):
    assert run(FakeDocker(), {"language": "bash", "files": FILES}).status_code == 422


@pytest.mark.parametrize("language", ["python", "node", "java"])
def test_each_language_has_an_image_and_command(language, monkeypatch):
    from app.runner import image_for

    assert image_for(language).startswith("skillproof-runner-")
    monkeypatch.setenv(RUNNERS[language].image_env, "custom:2")
    assert image_for(language) == "custom:2"


def test_archive_creates_folders_first():
    data = archive([SourceFile(path="test/t.mjs", content="a"), SourceFile(path="src/a.js", content="b")])
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        assert [m.name for m in tar.getmembers()][:2] == ["src", "test"]
