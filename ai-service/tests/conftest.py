import pytest
from fastapi.testclient import TestClient

TEST_TOKEN = "test-service-token-0123456789"


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", TEST_TOKEN)
    monkeypatch.setenv("LLM_PROVIDER", "fake")
    from app.config import get_settings

    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture
def registry():
    from app.config import get_settings
    from app.prompts import PromptRegistry

    return PromptRegistry(get_settings().prompts_dir)
