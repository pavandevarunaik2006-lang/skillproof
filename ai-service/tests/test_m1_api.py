"""The M1 endpoints end to end through FastAPI."""

import pytest

from tests.conftest import TEST_TOKEN
from tests.git_fixture import STUDENT, make_repo

HEADERS = {"X-Service-Token": TEST_TOKEN}


@pytest.fixture
def local_client(tmp_path, monkeypatch):
    monkeypatch.setenv("WORKSPACE_DIR", str(tmp_path / "ws"))
    monkeypatch.setenv("ALLOW_LOCAL_CLONE", "true")
    from fastapi.testclient import TestClient

    from app.config import get_settings
    from app.main import app

    get_settings.cache_clear()
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize("method,path", [("post", "/ai/v1/ingest"), ("post", "/ai/v1/claimcheck"),
                                         ("post", "/ai/v1/normalize-claim"), ("post", "/ai/v1/explain"),
                                         ("delete", "/ai/v1/workspaces/repo-1")])
def test_every_m1_endpoint_needs_the_service_token(client, method, path):
    assert getattr(client, method)(path).status_code == 401


def test_ingest_then_claimcheck_then_delete(local_client, tmp_path):
    origin = make_repo(tmp_path)

    ingested = local_client.post("/ai/v1/ingest", headers=HEADERS, json={
        "repo_key": "repo-1", "clone_url": str(origin), "branch": "main", "author_emails": [STUDENT]})
    assert ingested.status_code == 200, ingested.text
    assert ingested.json()["student_commits"] == 5

    checked = local_client.post("/ai/v1/claimcheck", headers=HEADERS, json={
        "skill": {"code": "spring-boot", "name": "Spring Boot", "aliases": ["springboot"]},
        "repo_keys": ["repo-1"],
        "documents": [{"document_id": 3, "kind": "REPORT", "filename": "report.pdf",
                       "text": "Our project uses Spring Boot."}]})
    assert checked.status_code == 200, checked.text
    matches = checked.json()["matches"]
    assert {(m["rule_id"], m["repo_key"], m["document_id"]) for m in matches} == {
        ("SPRING-TRANSACTIONAL", "repo-1", None), ("SPRING-BEAN", "repo-1", None),
        ("DOC-REPORT-MENTION", None, 3)}

    assert local_client.delete("/ai/v1/workspaces/repo-1", headers=HEADERS).status_code == 204
    missing = local_client.post("/ai/v1/claimcheck", headers=HEADERS, json={
        "skill": {"code": "java", "name": "Java"}, "repo_keys": ["repo-1"]})
    assert missing.status_code == 409
    assert missing.json()["type"].endswith("/workspace-missing")


def test_ingest_problem_details(local_client):
    response = local_client.post("/ai/v1/ingest", headers=HEADERS, json={
        "repo_key": "repo-1", "clone_url": "-bad", "branch": "main"})

    assert response.status_code == 400
    assert response.headers["content-type"] == "application/problem+json"


def test_ingest_validates_keys_and_branches(local_client):
    bad_key = local_client.post("/ai/v1/ingest", headers=HEADERS, json={
        "repo_key": "../x", "clone_url": "https://github.com/a/b", "branch": "main"})
    bad_branch = local_client.post("/ai/v1/ingest", headers=HEADERS, json={
        "repo_key": "repo-1", "clone_url": "https://github.com/a/b", "branch": "main --upload-pack x"})

    assert bad_key.status_code == 422 and bad_branch.status_code == 422


def test_normalize_endpoint(client):
    response = client.post("/ai/v1/normalize-claim", headers=HEADERS, json={
        "text": "springboot", "skills": [{"code": "spring-boot", "name": "Spring Boot"},
                                         {"code": "java", "name": "Java"}]})

    body = response.json()
    assert body["candidates"][0]["code"] == "spring-boot"
    assert body["confident"] is True


def test_explain_endpoint_returns_the_llm_call_for_logging(client):
    response = client.post("/ai/v1/explain", headers=HEADERS, json={
        "skill_name": "Java", "facts": [{"rule_id": "JAVA-CLASS", "file_path": "src/A.java", "line_start": 1,
                                         "line_end": 4, "level": 2}]})

    body = response.json()
    assert body["used_fallback"] is False
    assert body["llm_call"]["purpose"] == "explain"
    assert len(body["llm_call"]["prompt_hash"]) == 64


def test_explain_with_no_facts_makes_no_llm_call(client):
    body = client.post("/ai/v1/explain", headers=HEADERS, json={"skill_name": "Java", "facts": []}).json()

    assert body["llm_call"] is None
    assert body["explanation"].startswith("No evidence found")
