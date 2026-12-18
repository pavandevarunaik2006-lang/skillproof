# SkillProof: notes for Claude Code and contributors

Evidence-based student skill verification. BE CSE 5th-semester mini-project, Srinivas Institute of Technology, Mangaluru, AY 2026–27.

- Requirements: `docs/PRD.md` (binding; cite FR-xx-n / NFR-n). Background only: `docs/RESEARCH.md`.
- Decisions where the PRD is silent: `docs/DECISIONS.md` (add a row: date, decision, reason).
- API: `docs/API.md`. Asset licences: `docs/ASSETS.md`.

## Non-negotiable principles

1. **The LLM never sets a verdict.** It only generates questions, grades one answer against a rubric, and rephrases stored facts. Verdict logic is plain, unit-tested Java in the backend.
2. **No AI-generated-code detection and no "cheating" labels anywhere.** Verdicts describe evidence, never intent.
3. **"No evidence found" is never shown as "false".** INSUFFICIENT is a neutral state.
4. **Privacy first (DPDP Act 2023, Rules 2025).** No GitHub call before consent (`ConsentService.requireActiveConsent`). GitHub tokens encrypted at rest. Only pseudonymous IDs plus code or answer text go to the LLM; never names, emails or USNs. Students can delete all their data. The audit log stores only pseudonymous IDs (D9).
5. **Sandbox has no network**: 1 CPU, 512 MB, 30 s timeout (`sandbox-runner/app/limits.py`).
6. **Secrets only from environment variables.** Commit `.env.example`, never `.env`.
7. **Grader output is validated against a JSON schema**, and `quote` must be an exact substring of the answer (`ai-service/app/grading.py`); otherwise flag for review (F3).
8. **Prompts are versioned files** in `ai-service/prompts/<name>.v<N>.md`; every LLM call is logged to `llm_calls` with the prompt hash. Never edit a released prompt version: add `v<N+1>`.

## Layout

```
docs/            PRD, research, decisions, API, assets
backend/         Spring Boot 3.5 (Java 21): auth, consent, audit, Flyway schema, scoring and review (M3)
ai-service/      FastAPI: LLMClient adapter + FakeLLMClient, prompts/, grading checks, analyzers (M1)
sandbox-runner/  FastAPI: the only service with the Docker socket; runs tests with no network (M2)
frontend/        React 19 + Vite + TS + Tailwind v4; src/design (tokens, components); see docs/REDESIGN.md
seed/            skills.csv (50 skills) and the generator for the V2 seed migration
eval/            agreement and calibration scripts (M5)
```

## Commands

Windows note: JDK 21 is at `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`. If `java` is not on PATH in a shell, set `JAVA_HOME` to it first.

| Task | Command (run from the repo root) |
| --- | --- |
| Everything in Docker | `cp .env.example .env` then `docker compose up --build` → http://localhost:3000 |
| Backend tests | `cd backend && ./mvnw test` (MySQL tests skip without Docker; CI runs them) |
| Backend run locally | `cd backend && ./mvnw spring-boot:run` (needs MySQL and the env vars in `.env.example`) |
| Python venv (once) | `python -m venv .venv && .venv/Scripts/pip install -r ai-service/requirements-dev.txt -r sandbox-runner/requirements-dev.txt` |
| AI service tests | `cd ai-service && ../.venv/Scripts/python -m pytest --cov=app` |
| AI service run | `cd ai-service && AI_SERVICE_TOKEN=dev-token-0123456789 ../.venv/Scripts/uvicorn app.main:app --port 8000` |
| Sandbox runner tests | `cd sandbox-runner && ../.venv/Scripts/python -m pytest` |
| Frontend dev | `cd frontend && npm install && npm run dev` → http://localhost:5173 (proxies `/api` to :8080) |
| Frontend checks | `cd frontend && npm run typecheck && npm test && npm run build` |
| End-to-end smoke | `docker compose up --build -d` then `cd frontend && npx playwright install chromium && npm run e2e` (needs Docker; CI runs it) |
| Regenerate skill seed | `python seed/generate_skill_migration.py` (only while V2 is unreleased) |

On Linux/macOS use `.venv/bin/` instead of `.venv/Scripts/`.

## Conventions

- **Commits**: Conventional Commits with requirement IDs, e.g. `feat(FR-CC-2): add React hooks analyzer`. One feature branch per milestone (`m0-skeleton`, `m1-evidence`, ...). Do not push unless asked.
- **Tests with the code.** Scoring rules (R1–R3, F1–F3) and every analyzer get table-driven unit tests; ≥70% coverage on scoring and analyzers (NFR-13).
- **Boring, readable code**: clear names, short functions, comments only where intent is not obvious. Faculty will read it in a viva.
- **Don't invent requirements.** Propose and wait.
- **Database**: Flyway owns the schema. Never edit an applied migration; add `V<n+1>__*.sql`. Hibernate runs with `ddl-auto: validate`.
- **Errors**: backend returns RFC 9457 problem details; throw `ApiExceptionHandler.ApiException` with a short problem type.
- **Security**: every new controller declares its roles (`@PreAuthorize` or the rules in `SecurityConfig`). Endpoints that touch GitHub or evidence call `ConsentService.requireActiveConsent` first.
- **Long work** (cloning, ClaimCheck) runs as a `Job`: `JobService.submit` starts it after the transaction commits; the UI polls `GET /jobs/{id}`.
- **Evidence levels** come only from analyzer rules (`ai-service/app/analyzers/`); each rule has an ID and a table-driven test. Documents never give more than level 1 (D31).
- **CodeViva**: questions keep their own snippet copy (D33); the LLM only writes questions and modify tasks and grades one answer. A modify task is used only after the sandbox shows its tests fail before and pass after (D35). Viva screens: no 3D, no animation, plain-text timer.
- **Verdicts** come only from `scoring/EvidenceScorer` (pure, table-tested against SciPy) via `VerdictService.recompute`, called after any event that changes an input; thresholds live in `skillproof.scoring` with a `rules-version` that must change with them. Faculty decisions go in `reviews` beside the system verdict, never over it (D40–D42).
- **TaskBridge and LiveProof (M4)**: challenges are practice only and never feed a verdict; a challenge is shown only after the sandbox checks its tests (D50). A LiveProof re-check is a LIVEPROOF viva scored by `VerdictService.scoreSession`; it never writes a verdict (D55). Badge pages show no code, paths or email (D54).
- **Sandbox commands** live only in `sandbox-runner/app/runner.py` (D37); never let a caller choose what runs.
- **Hibernate `validate`**: map `CHAR(n)` columns with `columnDefinition = "CHAR(n)"`.
- **Frontend design**: tokens only from `src/design/tokens.css` (CSS variables exposed to Tailwind via `@theme` in `index.css`) and `src/design/motion.ts`. No hard-coded colours, durations or easings in components. Show new components on `/design`.
- **One calm product (D57, D59)**: no 3D and no route transitions. Only the public landing page and `/demo` may animate (`pages/landing/motion.tsx`), always respecting reduced motion. Light theme by default with a matching dark theme. Plex Sans for the interface, Plex Mono for code and measurements, Source Serif for record headings. Status uses square tags; the evidence ladder and interval scale are the signature components. **Viva and review screens contain no distracting motion.**
- **Public pages show the product, not decoration**: example data is labelled as sample data, and every figure names its source. Credit every asset in `docs/ASSETS.md`.
