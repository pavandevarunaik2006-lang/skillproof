"""SkillProof AI service. Internal only: called by the backend, never by the browser."""

from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI

from app.config import get_settings
from app.llm.factory import build_llm_client
from app.prompts import PromptRegistry
from app.routes import router as m1_router
from app.viva.sandbox import HttpSandbox
from app.viva_routes import router as viva_router
from app.taskbridge_routes import router as taskbridge_router
from app.security import require_service_token


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.prompts = PromptRegistry(settings.prompts_dir)
    app.state.llm = build_llm_client(settings)
    app.state.sandbox = HttpSandbox(settings.sandbox_runner_url, settings.sandbox_runner_token)
    yield


app = FastAPI(
    title="SkillProof AI service",
    version="0.1.0",
    description="ClaimCheck analyzers, CodeViva question generation and grading. Internal network only.",
    lifespan=lifespan,
)


@app.get("/health", tags=["health"])
def health() -> dict:
    return {
        "status": "UP",
        "service": "ai-service",
        "llm_client": app.state.llm.name,
        "prompts": app.state.prompts.summary(),
    }


v1 = APIRouter(prefix="/ai/v1", dependencies=[Depends(require_service_token)], tags=["ai"])


@v1.get("/ping")
def ping() -> dict:
    """Lets the backend check that its service token is accepted."""
    return {"status": "ok"}


app.include_router(v1)
app.include_router(m1_router)
app.include_router(viva_router)
app.include_router(taskbridge_router)
