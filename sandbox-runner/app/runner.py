"""Runs one modify-task test bundle in a throwaway container (FR-CV-4, NFR-5).

The caller sends only a language and a few files: src/ holds the student's file and test/
the hidden tests. The command for each language is fixed here, so no caller can choose what
runs. Every container gets the limits in limits.py (no network, 1 CPU, 512 MB, read-only
root, 30-second timeout), runs as an unprivileged user and is removed afterwards.
"""

import io
import os
import re
import tarfile
import time
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.limits import SANDBOX_LIMITS, SandboxLimits, docker_run_kwargs

Language = Literal["python", "node", "java"]
FILE_PATH = re.compile(r"^(src|test)/[A-Za-z0-9_.-]{1,120}$")
MAX_TOTAL_BYTES = 1_000_000
MAX_OUTPUT_CHARS = 20_000
RUNNER_UID = 10001


@dataclass(frozen=True)
class Runner:
    image_env: str
    default_image: str
    command: str
    environment: dict[str, str]


RUNNERS: dict[str, Runner] = {
    "python": Runner("RUNNER_IMAGE_PYTHON", "skillproof-runner-python:1",
                     "python -m pytest -q -p no:cacheprovider test",
                     {"PYTHONPATH": "/work/src", "PYTHONDONTWRITEBYTECODE": "1"}),
    "node": Runner("RUNNER_IMAGE_NODE", "skillproof-runner-node:1",
                   "node --test --experimental-strip-types --no-warnings test/*.test.mjs", {}),
    "java": Runner("RUNNER_IMAGE_JAVA", "skillproof-runner-java:1",
                   "mkdir -p /tmp/classes && javac -nowarn -d /tmp/classes -cp /opt/junit/junit.jar "
                   "$(find /work -name '*.java') && java -jar /opt/junit/junit.jar execute "
                   "--class-path /tmp/classes --scan-class-path --disable-banner --details=tree --fail-if-no-tests",
                   {"JAVA_TOOL_OPTIONS": "-Xmx256m -XX:TieredStopAtLevel=1"}),
}


class SourceFile(BaseModel):
    path: str = Field(max_length=130)
    content: str

    @field_validator("path")
    @classmethod
    def flat_path(cls, value: str) -> str:
        if not FILE_PATH.match(value) or ".." in value:
            raise ValueError("path must be src/<name> or test/<name>")
        return value


class RunRequest(BaseModel):
    language: Language
    files: list[SourceFile] = Field(min_length=2, max_length=20)

    @field_validator("files")
    @classmethod
    def small_enough(cls, files: list[SourceFile]) -> list[SourceFile]:
        if sum(len(f.content.encode("utf-8")) for f in files) > MAX_TOTAL_BYTES:
            raise ValueError("files are larger than 1 MB in total")
        if len({f.path for f in files}) != len(files):
            raise ValueError("file paths must be unique")
        if not any(f.path.startswith("test/") for f in files):
            raise ValueError("at least one test/ file is required")
        return files


class RunResponse(BaseModel):
    status: Literal["passed", "failed", "timeout", "error"]
    exit_code: int | None
    duration_ms: int
    output: str


class DockerUnavailable(Exception):
    """Docker or the runner image cannot be used: an infrastructure problem, not a test result."""


def image_for(language: str) -> str:
    runner = RUNNERS[language]
    return os.environ.get(runner.image_env, runner.default_image)


def archive(files: list[SourceFile]) -> bytes:
    """A tar of the files, owned by the runner user, ready for put_archive into /work."""
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as tar:
        for folder in sorted({f.path.split("/")[0] for f in files}):
            info = tarfile.TarInfo(folder)
            info.type, info.mode, info.uid, info.gid = tarfile.DIRTYPE, 0o755, RUNNER_UID, RUNNER_UID
            tar.addfile(info)
        for f in files:
            data = f.content.encode("utf-8")
            info = tarfile.TarInfo(f.path)
            info.size, info.mode, info.uid, info.gid = len(data), 0o644, RUNNER_UID, RUNNER_UID
            tar.addfile(info, io.BytesIO(data))
    return buffer.getvalue()


def run_tests(docker_client, request: RunRequest, limits: SandboxLimits = SANDBOX_LIMITS) -> RunResponse:
    import docker.errors

    runner = RUNNERS[request.language]
    try:
        container = docker_client.containers.create(
            image_for(request.language), command=["sh", "-c", runner.command], working_dir="/work",
            environment=runner.environment, user=f"{RUNNER_UID}:{RUNNER_UID}",
            tmpfs={"/tmp": "rw,size=64m"}, **docker_run_kwargs(limits))
    except (docker.errors.ImageNotFound, docker.errors.APIError) as error:
        raise DockerUnavailable(str(error)) from error

    started = time.monotonic()
    try:
        container.put_archive("/work", archive(request.files))
        container.start()
        try:
            exit_code = container.wait(timeout=limits.timeout_s)["StatusCode"]
            status = "passed" if exit_code == 0 else "failed"
        except Exception:  # requests' ReadTimeout or a dropped connection: stop it either way
            container.kill()
            exit_code, status = None, "timeout"
        output = container.logs(stdout=True, stderr=True).decode("utf-8", errors="replace")
    finally:
        container.remove(force=True, v=True)
    duration_ms = int((time.monotonic() - started) * 1000)
    if status == "timeout":
        output += f"\n[stopped after {limits.timeout_s} seconds]"
    return RunResponse(status=status, exit_code=exit_code, duration_ms=duration_ms,
                       output=output[-MAX_OUTPUT_CHARS:])
