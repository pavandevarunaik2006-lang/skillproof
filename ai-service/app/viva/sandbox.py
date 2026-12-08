"""Client for the sandbox runner, the only service that can start containers (D8, NFR-5)."""

from dataclasses import dataclass
from typing import Protocol

import httpx


@dataclass(frozen=True)
class RunResult:
    status: str  # passed, failed, timeout or error
    exit_code: int | None
    duration_ms: int
    output: str

    @property
    def passed(self) -> bool:
        return self.status == "passed"


class Sandbox(Protocol):
    def run(self, language: str, files: dict[str, str]) -> RunResult: ...


class SandboxUnavailable(Exception):
    pass


class HttpSandbox:
    def __init__(self, url: str, token: str, timeout_s: float = 90.0):
        self._url = url.rstrip("/")
        self._token = token
        self._timeout = timeout_s

    def run(self, language: str, files: dict[str, str]) -> RunResult:
        body = {"language": language, "files": [{"path": p, "content": c} for p, c in files.items()]}
        try:
            response = httpx.post(f"{self._url}/run", json=body, headers={"X-Service-Token": self._token},
                                  timeout=self._timeout)
        except httpx.HTTPError as error:
            raise SandboxUnavailable(str(error)) from error
        if response.status_code != 200:
            raise SandboxUnavailable(f"sandbox runner answered {response.status_code}")
        data = response.json()
        return RunResult(data["status"], data.get("exit_code"), data.get("duration_ms", 0), data.get("output", ""))
