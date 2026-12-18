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
| GET | `/github/status` | Student | Whether the GitHub App is configured and connected, and the login | FR-EV-1 | M1 |
| GET | `/github/oauth/start` | Student | Install and authorise URLs with a signed `state` | FR-EV-1, D3, D29 | M1 |
| POST | `/github/oauth/callback` | Student | Body `{code, state}`; exchanges the code for an encrypted user token | FR-EV-1, D29 | M1 |
| DELETE | `/github/connection` | Student | Forget the GitHub token | NFR-1 | M1 |
| GET | `/repos` | Student | Selected repositories with ingest status | FR-EV-2 | M1 |
| GET | `/repos/available` | Student | Repositories the App can read, with size and whether already selected | FR-EV-1, D29 | M1 |
| POST | `/repos` | Student | Body `{fullName}`; select a repository (≤ 50 MB, ≤ 10 repos) and start an INGEST job | FR-EV-2, FR-EV-4 | M1 |
| POST | `/repos/public` | Student | Body `{fullName, login}`; add a public repository without the GitHub App and start an INGEST job | FR-EV-2, D58 | M4 |
| DELETE | `/repos/{id}` | Student | Remove a repository, its files, evidence and clone | NFR-1 | M1 |
| GET | `/uploads` | Student | Uploaded documents | FR-EV-3 | M1 |
| POST | `/uploads` | Student | Multipart `file` (PDF ≤ 10 MB) and `kind` (CERTIFICATE or REPORT); stores extracted text only | FR-EV-3, D28 | M1 |
| DELETE | `/uploads/{id}` | Student | Delete a document and its evidence | NFR-1 | M1 |
| POST | `/claims/normalize` | Student | Body `{text}`; up to three catalogue matches and whether the best is confident | FR-CC-1, D25 | M1 |
| GET / POST | `/claims` | Student | List claims; create one with `{skillCode, level, rawText}` (one per skill) | FR-CC-1 | M1 |
| POST | `/claims/{id}/analyze` | Student | Start a CLAIMCHECK job; returns `{claimId, jobId}` | FR-CC-2 | M1 |
| GET | `/jobs/{id}` | Student | Job status (QUEUED, RUNNING, DONE, FAILED), result or error; own jobs only | D12 | M1 |
| GET | `/claims/{id}/evidence` | Student (own), Faculty, Admin | Claim, explanation and evidence items with level, rule ID, file and lines, GitHub link at the analysed commit, and authorship share | FR-CC-3, FR-CC-4, FR-EV-4 | M1 |
| POST | `/claims/{id}/viva` | Student | Body `{mode}` (ASSESSED or PRACTICE); starts a VIVA_PREPARE job and returns `{sessionId, jobId}`. An unfinished assessed viva is returned instead of a new one; a finished one gives 409 `viva-already-taken`. 409 `no-eligible-code` without student-authored level 2–3 code; 429 `llm-daily-cap` over the daily cap | FR-CV-1, FR-CV-5, NFR-10, D32 | M2 |
| GET | `/claims/{id}/viva` | Student | The claim's viva sessions | FR-CV-5 | M2 |
| GET | `/viva/{sessionId}` | Student | Session state: the current question with its code and seconds left, the modify task once every question is answered, and per-answer feedback once finished. **Showing a question starts its timer** | FR-CV-2, US-4 | M2 |
| POST | `/viva/{sessionId}/answers` | Student | Body `{questionId, answer}` (≤ 10,000 chars); only the current question; late answers are kept and flagged; grading runs in the background | FR-CV-2, FR-CV-3 | M2 |
| POST | `/viva/{sessionId}/modify` | Student | Body `{content}`: the whole edited file (≤ 200,000 chars); hidden tests run in the sandbox (MODIFY_RUN job). Assessed: one run; practice: any number | FR-CV-4, D35, D36 | M2 |
| POST | `/viva/{sessionId}/finish` | Student | Closes the viva and shows feedback; needs every question answered | FR-CV-2 | M2 |
| GET | `/claims/{id}/card` | Student (own), Faculty, Admin | EvidenceCard: latest verdict (system state, state after review, estimate, 90% interval, threshold, ladder level, reason codes, rules version, inputs hash), every observation with its source ID, the counted viva answers, the modify summary, the review note and the request for review. `verdict` is null before ClaimCheck | FR-EC-1, FR-EC-2, D39, D40 | M3 |
| POST | `/verdicts/{id}/appeal` | Student | Body `{reason}` (20–2,000 chars); latest verdict only, one per verdict (409 `appeal-exists`, `verdict-superseded`); the claim becomes UNDER_REVIEW | FR-EC-4, D42 | M3 |
| GET | `/review/queue` | Faculty, Admin | Latest flagged, unreviewed verdicts and open requests for review, oldest first; students shown by pseudonym | FR-FR-1, D43 | M3 |
| GET | `/review/verdicts/{id}` | Faculty, Admin | The card plus every answer (text, grader score, quote, rationale, flag note), the patch, test output and log reference, review history and the open request | FR-FR-1 | M3 |
| POST | `/review/verdicts/{id}/decision` | Faculty, Admin | Body `{action: CONFIRM \| OVERRIDE, newState?, note}` (note ≥ 10 chars); latest verdict only; resolves open requests; audited | FR-FR-2, FR-FR-4, D42 | M3 |
| POST | `/review/answers/{id}/score` | Faculty, Admin | Body `{score: 0–3}` for a FLAGGED answer; the verdict is recomputed | F3, D41 | M3 |
| POST | `/review/vivas/{id}/extend-time` | Faculty, Admin | Body `{seconds}`; extra time per question for an open viva (≤ 1,800 s in total) | NFR-11, D46 | M3 |
| GET | `/marking/next` | Faculty, Admin | The next answer to mark blind (question, code, answer; no grade, no student), or 204 | FR-FR-3, D44 | M3 |
| POST | `/marking/answers/{id}` | Faculty, Admin | Body `{score: 0–3, note?}`; one mark per marker per answer; returns marking stats | FR-FR-3 | M3 |
| GET | `/marking/stats` | Faculty, Admin | Marks by you, answers with one and with two marks | FR-FR-3 | M3 |
| DELETE | `/me/data` | Student | Body `{confirm: "DELETE"}`; removes repository copies, modify-task folders and every student row; returns counts. 409 `jobs-running` while a job runs | FR-AC-3, D45 | M3 |
| POST | `/resume/analyze` | Student | Multipart `file` (PDF, up to 5 pages). Returns `pages`, `words`, `githubLinked`, `quantifiedLines` and `skills[]` (`code`, `name`, `category`, `mentions`, `inContext`, `excerpt`). Nothing is stored. | D63 | M4 |
| GET | `/admin/users` | Admin | Staff accounts and the number of students (students are not listed) | FR-AC-1, D61 | M4 |
| GET | `/admin/audit` | Admin | Total entries and the newest 200 audit entries, actors as pseudonymous IDs | FR-FR-4, D61 | M4 |
| GET | `/admin/export` | Admin | Anonymised evaluation CSV | US-10 | M5 |
| GET | `/skills/graph` | Any signed-in | 50 skills (code, name, category) and PREREQUISITE / RELATED edges; for students each node also carries its claim and the state the EvidenceCard shows (SUPPORTED, WEAK, INSUFFICIENT, NOT_ASSESSED) | FR-SG-1, D49 | M4 |
| GET | `/taskbridge/roles` | Any signed-in | The four role profiles with their practice language | FR-TB-1, D48 | M4 |
| GET | `/taskbridge/roles/{code}/gap` | Student | Gap report: each required skill with its status (MET, BELOW_LEVEL, WEAK, NO_EVIDENCE, NOT_ASSESSED, NOT_CLAIMED), depth in the graph, the unmet skills it waits for, and its practice language and ready challenges | FR-TB-1 | M4 |
| GET | `/taskbridge/skills/{code}/challenges?language=` | Student | Sandbox-checked challenges for a skill, whether one is being written, and whether more can be asked for (at most 3). 400 `no-challenges` for a skill or language without practice | FR-TB-2, D50, D53 | M4 |
| POST | `/taskbridge/skills/{code}/challenges` | Student | Body `{language}`; starts a CHALLENGE_GENERATE job (202 `{challengeId, jobId}`); an already running one is returned. 409 `enough-challenges` | FR-TB-2, D50 | M4 |
| GET | `/taskbridge/challenges/{id}` | Student | Statement, file name, starter code and your last 10 runs; never the tests or the reference | FR-TB-2 | M4 |
| POST | `/taskbridge/challenges/{id}/attempts` | Student | Body `{content}` (whole file, ≤ 200,000 chars); runs the hidden tests (CHALLENGE_RUN job). 409 `attempt-running`. Practice only | FR-TB-2 | M4 |
| GET / POST | `/badges` | Student | Your badges with their re-check requests; create one with `{claimId, holderName?}` for a claim whose latest card shows Supported (409 `not-supported`) | FR-LP-1, D54 | M4 |
| DELETE | `/badges/{id}` | Student | Unpublish a badge and its re-check history | FR-LP-1, NFR-1 | M4 |
| POST | `/recheck-requests/{id}/accept` | Student | Starts a LIVEPROOF viva (3 fresh questions × 100 s and a modify task); returns `{requestId, sessionId, jobId}` | FR-LP-2, D55 | M4 |
| POST | `/recheck-requests/{id}/decline` | Student | Declines; the badge shows "last re-check declined" | FR-LP-2 | M4 |
| GET | `/public/badges/{slug}` | Public | Badge page: skill, optional name, claimed level, status, dates, evidence summary (counts and scores, no code or file paths), rules version and re-check history | FR-LP-1, NFR-2 | M4 |
| POST | `/public/badges/{slug}/recheck` | Public | Body `{email}`; 202. One open request per badge, 3 per badge per day, 5 per client per hour (429 `too-many-requests`) | FR-LP-2, D51 | M4 |

Errors use RFC 9457 problem details (`application/problem+json`).

Endpoints that touch GitHub or evidence return `403` with problem type `consent-required` until the student has granted the current consent version (FR-AC-2).

## Internal AI service API (FastAPI, base path `/ai/v1`)

Reachable only on the internal Docker network. Every request carries `X-Service-Token` (shared secret from `AI_SERVICE_TOKEN`). The AI service never talks to the browser or the database.

| Method | Path | Purpose | Requirement | Status |
| --- | --- | --- | --- | --- |
| GET | `/health` | Liveness, LLM client name, prompt versions | NFR-12 | M0 |
| POST | `/ai/v1/ingest` | Clone a repo (single branch), check size, compute authorship per file with `git blame` | FR-EV-2, FR-EV-4 | M1 |
| DELETE | `/ai/v1/workspaces/{key}` | Delete a clone | NFR-1 | M1 |
| POST | `/ai/v1/claimcheck` | Run rule-based analyzers for a skill over clones and document text; return evidence items (strongest first) | FR-CC-2 | M1 |
| POST | `/ai/v1/normalize-claim` | Map free text to up to three skills (D25) | FR-CC-1 | M1 |
| POST | `/ai/v1/viva/questions` | Read snippet windows (≤ 60 lines) around evidence, generate questions per snippet, keep only those citing the snippet; returns snippets with hashes | FR-CV-1 | M2 |
| POST | `/ai/v1/viva/grade` | Grade one answer; schema and quote checked, retried once, else FLAGGED | FR-CV-3, F3 | M2 |
| POST | `/ai/v1/modify/task` | Generate a change request, hidden tests and a reference; READY only if the tests fail on the original and pass on the reference in the sandbox | FR-CV-4 | M2 |
| POST | `/ai/v1/modify/run` | Run the hidden tests on the student's file in the sandbox; returns pass or fail, a summary, the unified diff and the log reference | FR-CV-4, NFR-5 | M2 |
| POST | `/ai/v1/challenges/generate` | Write a practice challenge (statement, starter, hidden tests, reference) from `challenge.v1`; READY only if the tests fail on the starter and pass on the reference in the sandbox, else REJECTED after two tries | FR-TB-2, D50 | M4 |
| POST | `/ai/v1/challenges/run` | Run a challenge's hidden tests on the student's file; 503 when the sandbox is down | FR-TB-2 | M4 |
| POST | `/ai/v1/explain` | Rephrase stored facts into a short explanation; falls back to a template if the LLM mentions anything not in the facts | FR-CC-4 | M1 |

Long-running calls return `202` with a job ID. Responses that used the LLM include an `llm_calls` array (purpose, model, prompt hash, tokens, latency, schema validity); the backend stores it (D7).

## Sandbox runner (internal)

| Method | Path | Purpose | Status |
| --- | --- | --- | --- |
| GET | `/health` | Liveness and Docker reachability | M0 |
| POST | `/run` | Body `{language: python \| node \| java, files: [{path: src/… or test/…, content}]}`; runs a fixed command per language in a throwaway container: no network, 1 CPU, 512 MB, read-only root, 30 s. Returns `{status: passed \| failed \| timeout \| error, exit_code, duration_ms, output}`; 503 if Docker or the runner image is missing | M2 |
