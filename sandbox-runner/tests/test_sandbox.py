from fastapi.testclient import TestClient

from app.limits import SANDBOX_LIMITS, docker_run_kwargs
from app.main import app

client = TestClient(app)


def test_limits_match_nfr5():
    assert SANDBOX_LIMITS.network_mode == "none"
    assert SANDBOX_LIMITS.cpus == 1.0
    assert SANDBOX_LIMITS.memory_mb == 512
    assert SANDBOX_LIMITS.timeout_s == 30
    assert SANDBOX_LIMITS.read_only_root is True


def test_docker_arguments_enforce_the_limits():
    kwargs = docker_run_kwargs()

    assert kwargs["network_mode"] == "none"
    assert kwargs["nano_cpus"] == 1_000_000_000
    assert kwargs["mem_limit"] == kwargs["memswap_limit"] == "512m"
    assert kwargs["read_only"] is True
    assert kwargs["cap_drop"] == ["ALL"]


def test_health_reports_missing_docker_without_failing(monkeypatch):
    monkeypatch.setenv("DOCKER_SOCKET", "/nonexistent/docker.sock")

    body = client.get("/health").json()

    assert body["status"] == "DEGRADED"
    assert body["docker"] == "UNAVAILABLE"


def test_run_requires_service_token(monkeypatch):
    monkeypatch.setenv("SANDBOX_RUNNER_TOKEN", "sandbox-token-0123456789")

    assert client.post("/run").status_code == 401
    assert client.post("/run", headers={"X-Service-Token": "wrong-token-0123456789"}).status_code == 401
    assert client.post("/run", headers={"X-Service-Token": "sandbox-token-0123456789"}).status_code != 401
