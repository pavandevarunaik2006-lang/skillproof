"""Internal M4 endpoints: TaskBridge practice challenges (FR-TB-2, D50).

Called only by the backend with the service token. Requests carry a skill code and a
language, or a practice attempt's code; never a student's name, email address or USN.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.ingest.repos import IngestError
from app.llm.client import LLMCallRecord
from app.routes import problem
from app.security import require_service_token
from app.taskbridge import challenges
from app.viva.sandbox import SandboxUnavailable

router = APIRouter(prefix="/ai/v1", dependencies=[Depends(require_service_token)], tags=["taskbridge"])
Language = Literal["python", "node", "java"]
FileName = Annotated[str, Field(min_length=3, max_length=100)]


class ChallengeRequest(BaseModel):
    language: Language
    skill_name: str = Field(min_length=1, max_length=120)
    skill_code: str = Field(min_length=1, max_length=64)
    seed: str = Field(min_length=1, max_length=64)


class ChallengeResponse(BaseModel):
    status: str
    title: str | None
    statement: str | None
    file_name: str | None
    starter: str | None
    test_name: str | None
    tests: str | None
    solution: str | None
    reason: str | None
    llm_calls: list[LLMCallRecord]


@router.post("/challenges/generate", response_model=ChallengeResponse)
def generate_challenge(body: ChallengeRequest, request: Request):
    prompt = request.app.state.prompts.latest("challenge")
    outcome = challenges.create_challenge(body.language, body.skill_name, body.skill_code, body.seed,
                                          request.app.state.llm, prompt, request.app.state.sandbox)
    return {"status": outcome.status, "title": outcome.title, "statement": outcome.statement,
            "file_name": outcome.file_name, "starter": outcome.starter, "test_name": outcome.test_name,
            "tests": outcome.tests, "solution": outcome.solution, "reason": outcome.reason,
            "llm_calls": outcome.calls}


class AttemptRequest(BaseModel):
    language: Language
    file_name: FileName
    content: str = Field(max_length=200_000)
    test_name: FileName
    tests: str = Field(min_length=1, max_length=50_000)


class AttemptResponse(BaseModel):
    status: str
    passed: bool
    summary: str
    output: str


@router.post("/challenges/run", response_model=AttemptResponse)
def run_attempt(body: AttemptRequest, request: Request):
    if not challenges.FILE_NAME[body.language].match(body.file_name) \
            or not challenges.LANGUAGES[body.language].test_name.match(body.test_name):
        return problem(IngestError(400, "bad-file-name", "File names do not match the challenge's language."))
    try:
        result = challenges.run_attempt(body.language, body.file_name, body.content, body.test_name, body.tests,
                                        request.app.state.sandbox)
    except SandboxUnavailable:
        return problem(IngestError(503, "sandbox-unavailable", "The test sandbox is unavailable. Try again later."))
    return result.__dict__
