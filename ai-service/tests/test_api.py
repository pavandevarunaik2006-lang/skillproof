from tests.conftest import TEST_TOKEN


def test_health_reports_fake_client_and_prompt_versions(client):
    body = client.get("/health").json()

    assert body["status"] == "UP"
    assert body["llm_client"] == "fake"
    assert set(body["prompts"]) == {"challenge", "explain", "modify_task", "viva_grade", "viva_questions"}


def test_internal_api_rejects_missing_token(client):
    assert client.get("/ai/v1/ping").status_code == 401


def test_internal_api_rejects_wrong_token(client):
    assert client.get("/ai/v1/ping", headers={"X-Service-Token": "wrong-token-xxxxxxxx"}).status_code == 401


def test_internal_api_accepts_service_token(client):
    response = client.get("/ai/v1/ping", headers={"X-Service-Token": TEST_TOKEN})

    assert response.status_code == 200


def test_openapi_is_enabled(client):
    assert client.get("/openapi.json").json()["info"]["title"] == "SkillProof AI service"
