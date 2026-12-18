# SkillProof

**Evidence-based student skill verification and assessment.**
BE CSE 5th-semester mini-project · Srinivas Institute of Technology, Mangaluru · AY 2026–27 · Guide: Prof. Shreya Shetty

Resumes list skills nobody checks, and a GitHub repository no longer proves understanding. SkillProof turns a student's skill claims into verdicts that are backed by their own code, tested for comprehension, honest about uncertainty, and reviewed by faculty.

1. **ClaimCheck** finds student-authored code that supports each claim, using rule-based analyzers, and rates each match from evidence level 1 to 3.
2. **CodeViva** asks 3–5 questions generated from that exact code, grades each answer on a 0–3 rubric with a quoted justification, then asks for one small change checked by hidden tests in a sandbox.
3. **EvidenceCard** combines everything into **Supported**, **Weak** or **Insufficient evidence**, with a 90% interval. Deterministic code; no language model decides.
4. **Faculty review** handles every uncertain or conflicting verdict and every appeal, with an append-only audit log.

What is new is the chain, not any single step: claim → evidence → comprehension check → calibrated, reviewable verdict. See [docs/RESEARCH.md](docs/RESEARCH.md) for existing systems and the gap.

## Principles

- AI assists; humans decide. The language model never sets a verdict.
- No AI-generated-code detection and no "cheating" labels. Verdicts describe evidence, never intent.
- "No evidence found" is never shown as "false".
- Privacy by design for the DPDP Act 2023 and Rules 2025: consent first, read-only GitHub access, pseudonymous IDs to the LLM, deletion on request.

## Run it

Requires Docker Desktop.

```bash
cp .env.example .env
docker compose up --build
```

- App: http://localhost:3000 (style guide at `/design`)
- Backend API docs: http://localhost:8080/swagger-ui.html
- The seeded admin account comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`.
- No LLM key is needed: `LLM_PROVIDER=fake` uses a deterministic fake grader, question writer and modify-task writer.
- Compose also builds three small runner images (`skillproof-runner-python`, `-node`, `-java`) for modify tasks; their services exit immediately, which is expected.

### Connecting GitHub (optional)

Evidence from GitHub needs a GitHub App that you create once (Settings → Developer settings → GitHub Apps → New):

- **Callback URL**: `http://localhost:3000/app/github/callback`, and tick **Request user authorization (OAuth) during installation**.
- **Permissions**: Repository → Contents: read-only, Metadata: read-only. Optionally Account → Email addresses: read-only (better authorship matching). Nothing else.
- Webhook: off.
- Put the App's **slug** (from its public URL), **Client ID** and a new **client secret** into `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET` in `.env`.

Without these, everything else works and the Evidence page explains that GitHub is not set up. PDF uploads work either way.

Developer commands (tests, running services one at a time) are in [CLAUDE.md](CLAUDE.md).

## Architecture

| Part | Technology |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, Cytoscape.js, Motion (toasts), Lucide icons; IBM Plex and Source Serif type |
| Backend | Java 21, Spring Boot 3.5, Spring Security (JWT), Spring Data JPA, Flyway, MySQL 8 |
| AI service | Python 3.11, FastAPI, Pydantic v2; LLM behind an `LLMClient` adapter |
| Sandbox | Docker containers with no network, 1 CPU, 512 MB, 30 s |
| Tests | JUnit 5 + Testcontainers, pytest, Vitest; Playwright smoke test from M3 |

The browser talks only to the backend. The backend owns the database and computes verdicts; it calls the AI service over an internal Docker network. Only the sandbox runner can start containers.

## Status

| Milestone | Scope | Status |
| --- | --- | --- |
| M0 Skeleton | Monorepo, Compose, schema, auth + roles, consent, design system, landing page | Done |
| M1 Evidence and ClaimCheck | GitHub App, cloning, authorship, analyzers, evidence list | Done |
| M2 CodeViva | Questions, timed answers, grading, modify tasks | Done |
| M3 EvidenceCard and review | Scoring, faculty queue, appeals, deletion, end-to-end test | Done |
| M4 P1 features | SkillGraph, TaskBridge, LiveProof, Open Badges 3.0 | In progress (Open Badges 3.0 export to do) |
| M5 Evaluation | Agreement and calibration scripts, hardening | |

## Documents

[PRD](docs/PRD.md) · [Research report](docs/RESEARCH.md) · [Decisions](docs/DECISIONS.md) · [API](docs/API.md) · [Assets and credits](docs/ASSETS.md)

## Demo data

With the backend and AI service running, `python seed/seed_demo.py` creates three demo accounts and real
demo data through the API (a public repository, six claims, ClaimCheck, two graded vivas and a badge).
All three use the password `SkillProof-Demo-2026`; use them only on a local or demo server.

| Role | Email |
| --- | --- |
| Student | demo.student@skillproof.test |
| Faculty | demo.faculty@skillproof.test |
| Admin | demo.admin@skillproof.test |

The sign-in page shows one-click buttons for them in development, or in Docker with `VITE_DEMO=1 docker compose up --build`.
A guided tour with sample data, needing no account, is at `/demo`.

Students also get **Resume check** (`/app/resume`: which resume skills the evidence backs, which need evidence, and what the resume leaves out; the file is not stored) and **Improve skills** (`/app/improve`: next steps for each claim, worked out from its evidence).
