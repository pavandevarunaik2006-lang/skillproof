"""Sandbox runner: the only SkillProof service with access to the Docker socket (D8).

It starts one short-lived container per test run with no network, 1 CPU, 512 MB of memory,
a 30-second timeout and a read-only base image (NFR-5), and returns pass or fail with the
test output. It never runs student code in its own process.
"""

import hmac
import os
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, status

from app.limits import SANDBOX_LIMITS
from app.runner import DockerUnavailable, RunRequest, RunResponse, run_tests


def require_service_token(x_service_token: Annotated[str | None, Header()] = None) -> None:
    expected = os.environ.get("SANDBOX_RUNNER_TOKEN", "")
    if not expected or x_service_token is None or not hmac.compare_digest(x_service_token, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid service token")


def docker_reachable() -> bool:
    """True when the Docker socket is mounted. A missing socket is reported, not fatal."""
    return os.path.exists(os.environ.get("DOCKER_SOCKET", "/var/run/docker.sock"))


def get_docker():
    """The Docker client. Tests replace this dependency with a fake."""
    import docker

    try:
        return docker.from_env()
    except docker.errors.DockerException as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Docker is unavailable") from error


app = FastAPI(title="SkillProof sandbox runner", version="0.2.0")


@app.get("/health")
def health() -> dict:
    docker_ok = docker_reachable()
    return {
        "status": "UP" if docker_ok else "DEGRADED",
        "service": "sandbox-runner",
        "docker": "UP" if docker_ok else "UNAVAILABLE",
        "limits": SANDBOX_LIMITS.model_dump(),
    }


@app.post("/run", dependencies=[Depends(require_service_token)], response_model=RunResponse)
def run(body: RunRequest, docker_client=Depends(get_docker)) -> RunResponse:
    try:
        return run_tests(docker_client, body)
    except DockerUnavailable as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="The test runner image is unavailable") from error
