# SkillProof API

Generated from the PRD section "API surface", plus the endpoints the decisions log adds. The live, exact contract is the OpenAPI spec each service serves:

- Backend: `http://localhost:8080/v3/api-docs` (Swagger UI at `/swagger-ui.html`)
- AI service: `http://localhost:8000/openapi.json` (Swagger UI at `/docs`), internal network only in Docker

Status column: **M0** = implemented now, otherwise the milestone that delivers it.

## Public backend API (Spring Boot, base path `/api/v1`, JWT bearer)

The React app calls only this API.

| Method | Path | Role | Purpose | Requirement | Status |
| --- | --- | --- | --- | --- | --- |
| GET | `/health` | Public | Liveness and database check | NFR-12 | M0 |
| POST | `/auth/register` | Public | Create a STUDENT account | FR-AC-1, D4 | M0 |
| POST | `/auth/login` | Public | Exchange email + password for a JWT | FR-AC-1 | M0 |
| GET | `/me` | Any signed-in | Current user and consent status | FR-AC-1 | M0 |
| POST | `/admin/users` | Admin | Create a FACULTY or ADMIN account | FR-AC-1, D4 | M0 |
| GET | `/consents/current` | Student | Latest consent text version and whether the student has granted it | FR-AC-2 | M0 |
| POST | `/consents` | Student | Record consent (version, scope) | FR-AC-2, NFR-1 | M0 |
| DELETE | `/consents` | Student | Revoke consent | NFR-1 | M0 |
| GET | `/skills` | Any signed-in | Seeded skill list | FR-CC-1 | M0 |
| GET | `/github/oauth/start`, `/github/oauth/callback` | Student | GitHub App sign-in (read-only) | FR-EV-1, D3 | M1 |
| GET / POST | `/repos` | Student | List GitHub repos; select repos to ingest | FR-EV-1, FR-EV-2 | M1 |
| POST | `/uploads` | Student | Certificate or report PDF | FR-EV-3 | M1 |
| GET / POST | `/claims` | Student | List and create claims | FR-CC-1 | M1 |
| POST | `/claims/{id}/analyze` | Student | Start a ClaimCheck job; returns job ID | FR-CC-2 | M1 |
| GET | `/jobs/{id}` | Student | Job status | D12 | M1 |
| GET | `/claims/{id}/evidence` | Student, Faculty | Evidence list | FR-CC-3 | M1 |
| POST | `/claims/{id}/viva` | Student | Start a viva session (ASSESSED or PRACTICE) | FR-CV-1, FR-CV-5 | M2 |
| POST | `/viva/{sessionId}/answers` | Student | Submit an answer | FR-CV-2 | M2 |
| POST | `/viva/{sessionId}/modify` | Student | Submit a patch for the modify task | FR-CV-4 | M2 |
| GET | `/claims/{id}/card` | Student, Faculty | EvidenceCard | FR-EC-1, FR-EC-2 | M3 |
| POST | `/verdicts/{id}/appeal` | Student | Request review | FR-EC-4 | M3 |
| GET | `/review/queue` | Faculty | Flagged cards and appeals, oldest first | FR-FR-1 | M3 |
| POST | `/review/{verdictId}` | Faculty | Confirm or override with a note | FR-FR-2 | M3 |
| DELETE | `/me/data` | Student | Delete all of the student's data | FR-AC-3 | M3 |
| GET | `/admin/export` | Admin | Anonymised evaluation CSV | US-10 | M5 |
| GET | `/badges/{slug}` | Public | Badge page data | FR-LP-1 | M4 |
| POST | `/badges/{slug}/recheck` | Public | Request a re-check (student must accept) | FR-LP-2 | M4 |

Errors use RFC 9457 problem details (`application/problem+json`).

Endpoints that touch GitHub or evidence return `403` with problem type `consent-required` until the student has granted the current consent version (FR-AC-2).

## Internal AI service API (FastAPI, base path `/ai/v1`)

Reachable only on the internal Docker network. Every request carries `X-Service-Token` (shared secret from `AI_SERVICE_TOKEN`). The AI service never talks to the browser or the database.

| Method | Path | Purpose | Requirement | Status |
| --- | --- | --- | --- | --- |
| GET | `/health` | Liveness, LLM client name, prompt versions | NFR-12 | M0 |
| POST | `/ai/v1/ingest` | Clone repo at a SHA, compute authorship per file | FR-EV-2, FR-EV-4 | M1 |
| POST | `/ai/v1/claimcheck` | Run analyzers for a skill; return evidence items | FR-CC-2 | M1 |
| POST | `/ai/v1/normalize-claim` | Map free text to a skill ID | FR-CC-1 | M1 |
| POST | `/ai/v1/viva/questions` | Generate questions from snippets | FR-CV-1 | M2 |
| POST | `/ai/v1/viva/grade` | Grade one answer; schema-validated JSON | FR-CV-3 | M2 |
| POST | `/ai/v1/modify/task` | Generate a change request + hidden tests; verify the reference patch | FR-CV-4 | M2 |
| POST | `/ai/v1/modify/run` | Apply a student patch and run tests in the sandbox | FR-CV-4, NFR-5 | M2 |
| POST | `/ai/v1/explain` | Rephrase stored facts into a short explanation | FR-CC-4 | M1 |

Long-running calls return `202` with a job ID. Responses that used the LLM include an `llm_calls` array (purpose, model, prompt hash, tokens, latency, schema validity); the backend stores it (D7).

## Sandbox runner (internal)

| Method | Path | Purpose | Status |
| --- | --- | --- | --- |
| GET | `/health` | Liveness and Docker reachability | M0 |
| POST | `/run` | Run a test bundle in a no-network container (1 CPU, 512 MB, 30 s) | M2 |
