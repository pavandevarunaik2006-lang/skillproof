"""Chooses the LLM client from LLM_PROVIDER, so the department can pick a provider later."""

from app.config import Settings
from app.llm.client import LLMClient
from app.llm.fake import FakeLLMClient


def build_llm_client(settings: Settings) -> LLMClient:
    provider = settings.llm_provider.strip().lower()
    if provider == "fake":
        return FakeLLMClient(model=settings.llm_model)
    raise ValueError(
        f"LLM_PROVIDER={settings.llm_provider!r} has no adapter yet. "
        "Add a subclass of LLMClient in app/llm/ and register it here."
    )
