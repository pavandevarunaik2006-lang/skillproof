"""Sandbox runner: the only SkillProof service with access to the Docker socket (D8).

It will start one short-lived container per test run with no network, 1 CPU, 512 MB of
memory, a 30-second timeout and a read-only base image (NFR-5). M0 ships the service
shell and the limits; the /run endpoint is implemented in M2.
"""

import hmac
import os
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, status

from app.limits import SANDBOX_LIMITS


def require_service_token(x_service_token: Annotated[str | None, Header()] = None) -> None:
    expected = os.environ.get("SANDBOX_RUNNER_TOKEN", "")
    if not expected or x_service_token is None or not hmac.compare_digest(x_service_token, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid service token")


def docker_reachable() -> bool:
    """True when the Docker socket is mounted. A missing socket is reported, not fatal."""
    return os.path.exists(os.environ.get("DOCKER_SOCKET", "/var/run/docker.sock"))


app = FastAPI(title="SkillProof sandbox runner", version="0.1.0")


@app.get("/health")
def health() -> dict:
    docker_ok = docker_reachable()
    return {
        "status": "UP" if docker_ok else "DEGRADED",
        "service": "sandbox-runner",
        "docker": "UP" if docker_ok else "UNAVAILABLE",
        "limits": SANDBOX_LIMITS.model_dump(),
    }


@app.post("/run", dependencies=[Depends(require_service_token)], status_code=status.HTTP_501_NOT_IMPLEMENTED)
def run() -> dict:
    return {"detail": "Test runs arrive in M2 (FR-CV-4)."}
