"""Settings from environment variables only (principle 6). See .env.example."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVICE_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    ai_service_token: str = Field(min_length=16)
    llm_provider: str = "fake"
    llm_model: str = "fake-deterministic-v1"
    llm_api_key: str = ""
    prompts_dir: Path = SERVICE_ROOT / "prompts"
    sandbox_runner_url: str = "http://sandbox-runner:8100"


@lru_cache
def get_settings() -> Settings:
    return Settings()
