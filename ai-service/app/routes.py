"""Internal M1 endpoints: ingest, ClaimCheck, claim normalisation and explanations.

Called only by the backend with the service token. Requests carry pseudonymous keys and
code or document text; never a student's name, email address or USN, except the git
author emails ingest needs to tell the student's lines apart (they are not stored here).
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import claimcheck
from app.analyzers.base import EvidenceType
from app.config import Settings, get_settings
from app.explain import Fact, explain
from app.ingest.repos import IngestError, ingest, remove_workspace, result_as_dict
from app.llm.client import LLMCallRecord
from app.normalize import SkillEntry, normalize
from app.security import require_service_token

router = APIRouter(prefix="/ai/v1", dependencies=[Depends(require_service_token)], tags=["ai"])
RepoKey = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")]


def problem(error: IngestError) -> JSONResponse:
    return JSONResponse(status_code=error.status, media_type="application/problem+json", content={
        "type": f"https://skillproof.local/problems/{error.problem}", "title": error.problem,
        "status": error.status, "detail": str(error)})


# ------------------------------------------------------------------ ingest (FR-EV-2, FR-EV-4)

class IngestRequest(BaseModel):
    repo_key: RepoKey
    clone_url: str
    branch: str = Field(min_length=1, max_length=255, pattern=r"^[^\s~^:?*\[\\]+$")
    token: str | None = None
    author_emails: list[str] = Field(default_factory=list, max_length=50)


class FileAuthorshipOut(BaseModel):
    path: str
    total_lines: int
    student_lines: int


class IngestResponse(BaseModel):
    repo_key: str
    head_sha: str
    size_bytes: int
    total_commits: int
    student_commits: int
    student_merges: int
    files: list[FileAuthorshipOut]


@router.post("/ingest", response_model=IngestResponse)
def ingest_repo(body: IngestRequest, settings: Annotated[Settings, Depends(get_settings)]):
    try:
        result = ingest(settings.workspace_dir, body.repo_key, body.clone_url, body.branch, body.token,
                        body.author_emails, settings.max_repo_mb * 1024 * 1024, settings.git_timeout_s,
                        allow_local=settings.allow_local_clone)
    except IngestError as error:
        return problem(error)
    return result_as_dict(result)


@router.delete("/workspaces/{repo_key}", status_code=204)
def delete_workspace(repo_key: RepoKey, settings: Annotated[Settings, Depends(get_settings)]):
    try:
        remove_workspace(settings.workspace_dir, repo_key)
    except IngestError as error:
        return problem(error)
    return Response(status_code=204)


# ------------------------------------------------------------------ ClaimCheck (FR-CC-2, FR-EV-3)

class SkillIn(BaseModel):
    code: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=120)
    aliases: list[str] = Field(default_factory=list, max_length=30)


class DocumentIn(BaseModel):
    document_id: int
    kind: Literal["CERTIFICATE", "REPORT"]
    filename: str = Field(max_length=255)
    text: str = Field(max_length=2_000_000)


class ClaimCheckRequest(BaseModel):
    skill: SkillIn
    repo_keys: list[RepoKey] = Field(default_factory=list, max_length=20)
    documents: list[DocumentIn] = Field(default_factory=list, max_length=20)


class MatchOut(BaseModel):
    repo_key: str | None
    document_id: int | None
    type: EvidenceType
    file_path: str
    line_start: int | None
    line_end: int | None
    rule_id: str
    level: int


class ClaimCheckResponse(BaseModel):
    skill: str
    matches: list[MatchOut]


@router.post("/claimcheck", response_model=ClaimCheckResponse)
def run_claimcheck(body: ClaimCheckRequest, settings: Annotated[Settings, Depends(get_settings)]):
    documents = [claimcheck.Document(d.document_id, EvidenceType(d.kind), d.filename, d.text) for d in body.documents]
    try:
        found = claimcheck.run(settings.workspace_dir, body.skill.code, [body.skill.name, *body.skill.aliases],
                               body.repo_keys, documents)
    except IngestError as error:
        return problem(error)
    return {"skill": body.skill.code, "matches": [
        {"repo_key": s.repo_key, "document_id": s.document_id, "type": s.match.type, "file_path": s.match.file_path,
         "line_start": s.match.line_start, "line_end": s.match.line_end, "rule_id": s.match.rule_id,
         "level": s.match.level} for s in found]}


# ------------------------------------------------------------------ normalisation (FR-CC-1)

class NormalizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=255)
    skills: list[SkillIn] = Field(min_length=1, max_length=500)


class CandidateOut(BaseModel):
    code: str
    name: str
    score: float


class NormalizeResponse(BaseModel):
    candidates: list[CandidateOut]
    confident: bool


@router.post("/normalize-claim", response_model=NormalizeResponse)
def normalize_claim(body: NormalizeRequest):
    entries = [SkillEntry(s.code, s.name, tuple(s.aliases)) for s in body.skills]
    candidates, confident = normalize(body.text, entries)
    return {"candidates": [c.__dict__ for c in candidates], "confident": confident}


# ------------------------------------------------------------------ explanation (FR-CC-4)

class FactIn(BaseModel):
    rule_id: str = Field(max_length=64)
    file_path: str = Field(max_length=1024)
    line_start: int | None = None
    line_end: int | None = None
    level: int = Field(ge=1, le=3)


class ExplainRequest(BaseModel):
    skill_name: str = Field(min_length=1, max_length=120)
    facts: list[FactIn] = Field(default_factory=list, max_length=200)


class ExplainResponse(BaseModel):
    explanation: str
    used_fallback: bool
    rejected_reason: str | None
    llm_call: LLMCallRecord | None


@router.post("/explain", response_model=ExplainResponse)
def explain_claim(body: ExplainRequest, request: Request):
    prompt = request.app.state.prompts.latest("explain")
    facts = [Fact(f.rule_id, f.file_path, f.line_start, f.line_end, f.level) for f in body.facts]
    result = explain(body.skill_name, facts, request.app.state.llm, prompt)
    return {"explanation": result.text, "used_fallback": result.used_fallback,
            "rejected_reason": result.rejected_reason, "llm_call": result.call}
