"""Internal M2 endpoints: viva questions, grading and modify tasks (FR-CV-1..4).

Called only by the backend with the service token. Requests carry evidence IDs, workspace
keys, code and answer text; never a student's name, email address or USN.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.ingest.repos import IngestError
from app.llm.client import LLMCallRecord
from app.routes import RepoKey, problem
from app.security import require_service_token
from app.viva import modify
from app.viva.grade import grade_answer
from app.viva.questions import SourcedSnippet, generate
from app.viva.snippets import read_snippet

router = APIRouter(prefix="/ai/v1", dependencies=[Depends(require_service_token)], tags=["viva"])
FilePath = Annotated[str, Field(min_length=1, max_length=1024)]


# ------------------------------------------------------------------ questions (FR-CV-1)

class SnippetRef(BaseModel):
    evidence_id: int
    repo_key: RepoKey
    file_path: FilePath
    line_start: int | None = Field(default=None, ge=1)
    line_end: int | None = Field(default=None, ge=1)


class QuestionsRequest(BaseModel):
    skill_name: str = Field(min_length=1, max_length=120)
    seed: str = Field(min_length=1, max_length=64)
    snippets: list[SnippetRef] = Field(min_length=1, max_length=5)
    max_questions: int = Field(default=5, ge=1, le=5)


class SnippetOut(BaseModel):
    evidence_id: int
    file_path: str
    line_start: int
    line_end: int
    code: str
    snippet_hash: str


class QuestionOut(BaseModel):
    evidence_id: int
    snippet_hash: str
    text: str
    file_path: str
    line_start: int
    line_end: int


class QuestionsResponse(BaseModel):
    snippets: list[SnippetOut]
    questions: list[QuestionOut]
    discarded: int
    llm_calls: list[LLMCallRecord]


@router.post("/viva/questions", response_model=QuestionsResponse)
def viva_questions(body: QuestionsRequest, request: Request, settings: Annotated[Settings, Depends(get_settings)]):
    try:
        sourced = [SourcedSnippet(s.evidence_id, read_snippet(settings.workspace_dir, s.repo_key, s.file_path,
                                                              s.line_start, s.line_end)) for s in body.snippets]
    except IngestError as error:
        return problem(error)
    prompt = request.app.state.prompts.latest("viva_questions")
    result = generate(request.app.state.llm, prompt, body.skill_name, body.seed, sourced, body.max_questions)
    return {
        "snippets": [{"evidence_id": s.evidence_id, "file_path": s.snippet.file_path,
                      "line_start": s.snippet.line_start, "line_end": s.snippet.line_end, "code": s.snippet.code,
                      "snippet_hash": s.snippet.sha256} for s in sourced],
        "questions": [q.__dict__ for q in result.questions],
        "discarded": result.discarded,
        "llm_calls": result.calls,
    }


# ------------------------------------------------------------------ grading (FR-CV-3)

class GradeRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    file_path: FilePath
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)
    snippet: str = Field(max_length=100_000)
    answer: str = Field(max_length=10_000)


class GradeResponse(BaseModel):
    status: str
    score: int | None
    quote: str | None
    rationale: str | None
    reason: str | None
    llm_calls: list[LLMCallRecord]


@router.post("/viva/grade", response_model=GradeResponse)
def viva_grade(body: GradeRequest, request: Request):
    prompt = request.app.state.prompts.latest("viva_grade")
    outcome = grade_answer(request.app.state.llm, prompt, body.question, body.file_path, body.line_start,
                           body.line_end, body.snippet, body.answer)
    return {"status": outcome.status, "score": outcome.score, "quote": outcome.quote,
            "rationale": outcome.rationale, "reason": outcome.reason, "llm_calls": outcome.calls}


# ------------------------------------------------------------------ modify tasks (FR-CV-4)

class TaskRequest(BaseModel):
    task_key: RepoKey
    skill_name: str = Field(min_length=1, max_length=120)
    repo_key: RepoKey
    file_path: FilePath
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)


class TaskResponse(BaseModel):
    status: str
    file_path: str
    instruction: str | None
    original: str | None
    reason: str | None
    llm_calls: list[LLMCallRecord]


@router.post("/modify/task", response_model=TaskResponse)
def modify_task(body: TaskRequest, request: Request, settings: Annotated[Settings, Depends(get_settings)]):
    prompt = request.app.state.prompts.latest("modify_task")
    try:
        outcome = modify.create_task(settings.workspace_dir, body.task_key, body.repo_key, body.file_path,
                                     body.line_start, body.line_end, body.skill_name, request.app.state.llm,
                                     prompt, request.app.state.sandbox)
    except IngestError as error:
        return problem(error)
    return {"status": outcome.status, "file_path": outcome.file_path, "instruction": outcome.instruction,
            "original": outcome.original, "reason": outcome.reason, "llm_calls": outcome.calls}


class RunRequest(BaseModel):
    task_key: RepoKey
    content: str = Field(max_length=200_000)


class RunResponse(BaseModel):
    status: str
    passed: bool
    summary: str
    output: str
    patch: str
    log_ref: str


@router.post("/modify/run", response_model=RunResponse)
def modify_run(body: RunRequest, request: Request, settings: Annotated[Settings, Depends(get_settings)]):
    try:
        result = modify.run_submission(settings.workspace_dir, body.task_key, body.content,
                                       request.app.state.sandbox)
    except IngestError as error:
        return problem(error)
    return result.__dict__
