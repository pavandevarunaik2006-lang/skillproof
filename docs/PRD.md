# SkillProof — Product Requirements Document

> Exported from the Claude Doc "SkillProof — Product Requirements Document (PRD) v1.0" on 2026-12-08. The Claude Doc is the editable original; re-export after changes.


## Overview

SkillProof turns a student's skill claims into evidence-backed, comprehension-tested and uncertainty-aware verdicts that faculty can review. It is a 5th-semester CSE mini-project (Srinivas Institute of Technology, Mangaluru, AY 2026–27; guide Prof. Shreya Shetty) built by a team of four over 16 weeks.

**Problem.** Resumes list skills nobody checks. Certificates show completion, not ability. A GitHub repo no longer proves understanding: a July 2026 study (Balepur et al.) found students who built with coding agents understood their own code much less.

**Product.** A student declares skills and connects repositories. SkillProof:

1. finds the code that supports each claim (ClaimCheck);
2. asks the student to explain and then modify that code (CodeViva);
3. combines the evidence into a three-state verdict with an interval (EvidenceCard);
4. sends doubtful cases to faculty, and suggests challenges to close gaps (TaskBridge).

**Differentiator.** Existing products either test candidates on employer-made tasks (CodeSignal, HackerRank, Workera) or score GitHub activity (GitRoll). None ask a student to explain and change *their own* code for *a specific claim*, show uncertainty, and keep a human in the loop. The P1 feature **LiveProof** goes further: a verified badge can be re-checked on demand with a fresh short viva.

**Principle.** AI assists; humans decide. The LLM never sets a final score, and the system never labels a student a cheater.

Companion document: *SkillProof — End-to-End Research Report* (existing systems, gaps, sources).

## Goals, non-goals and success metrics

Success means faculty agree with SkillProof's verdicts about as often as they agree with each other, on a real cohort of consenting students.

**Goals**

- G1. Link every claimed skill to concrete evidence, or say plainly that none was found.
- G2. Test comprehension of the student's own code through explanation and modification.
- G3. Show a verdict, interval, evidence and limits for every assessed skill.
- G4. Route uncertain verdicts to faculty, and log every review.
- G5. Give each student a gap report with tested practice challenges.

**Non-goals**

- Detecting AI-generated code or labelling academic misconduct.
- Replacing faculty grading or campus placement processes.
- Voice vivas, a mobile app, or integration with DigiLocker in this release.
- Supporting code hosts other than GitHub.

**Success metrics**

| ID | Metric | Target for the final review |
| --- | --- | --- |
| M1 | Cohen's kappa, ClaimCheck vs each faculty rater | Within 0.10 of faculty–faculty kappa |
| M2 | Weighted kappa, CodeViva grader vs faculty | At least 0.6, with exact agreement % also reported |
| M3 | Share of faculty ratings inside the EvidenceCard interval | At least 80% |
| M4 | TaskBridge challenges that pass sandbox tests | At least 3 per target role, 100% passing reference solutions |
| M5 | System Usability Scale (SUS), students and faculty | At least 68 (industry average) |
| M6 | Pilot size | 20–30 students, 3–5 claims each |

Targets M1–M3 are aims, not promises; the report states the measured values honestly either way.

## Users and user stories

Three roles use SkillProof; a fourth, the external verifier, only appears with LiveProof.

| Role | Who | Main need |
| --- | --- | --- |
| Student | BE CSE students | Show real skills, find gaps, prepare for placements |
| Faculty reviewer | Guides, course instructors | Review uncertain verdicts and viva answers quickly |
| Admin | Department coordinator | Manage users, skill list, consent records and audit log |
| Verifier (P1) | Recruiter or faculty with a badge link | Re-check a badge with the student's consent |

**Core user stories**

- US-1. As a student, I declare skills and a claimed level so SkillProof knows what to check.
- US-2. As a student, I connect GitHub with read-only access and choose which repos to include.
- US-3. As a student, I see which files support each claim, and which claims have no evidence.
- US-4. As a student, I take a short viva on my own code and get feedback on each answer.
- US-5. As a student, I make a requested change to my code and see the test result.
- US-6. As a student, I see each skill's verdict, interval and reasons, and can request a review.
- US-7. As a student, I get a gap report and practice challenges for a target role.
- US-8. As faculty, I see a queue of uncertain verdicts with evidence and answers, and I confirm or override them with a note.
- US-9. As faculty, I double-mark a sample of viva answers so agreement can be measured.
- US-10. As an admin, I export anonymised evaluation data and audit logs.
- US-11 (P1). As a student, I share a badge link; as a verifier, I request a re-check that the student must accept.

## Scope and priorities

P0 is the minimum to demonstrate the novelty claims; nothing in P1 starts until P0 works end to end.

| Priority | Feature | Release | Notes |
| --- | --- | --- | --- |
| P0 | Auth, roles, consent | MVP | JWT, three roles, consent screen before any GitHub access |
| P0 | Evidence intake | MVP | GitHub read-only OAuth, repo selection, file uploads (PDF certificates, project reports) |
| P0 | ClaimCheck | MVP | Static analysis maps claims to files; evidence levels 0–3 |
| P0 | CodeViva (explain) | MVP | 3–5 questions per claim from the student's code, rubric grading with quoted evidence |
| P0 | CodeViva (modify) | MVP | One change request per claim, tests run in a sandbox |
| P0 | EvidenceCard | MVP | Three-state verdict, interval, reasons, review flag |
| P0 | Faculty review queue + audit log | MVP | Confirm or override with a note |
| P1 | SkillGraph | Release 2 | 40–60 CS skills from ESCO or Lightcast, prerequisite edges |
| P1 | TaskBridge | Release 2 | Gap report for a target role, 3+ tested challenges |
| P1 | LiveProof | Release 2 | Badge page, consent-gated re-check, fresh viva |
| P1 | Open Badges 3.0 export | Release 2 | Signed JSON credential with evidence links |
| P2 | OwnershipLens | Stretch | git blame survival and commit share in team repos |
| P2 | SkillDrift | Stretch | Evidence decay and trend per skill |
| Out | AI-code detection, voice viva, mobile app, DigiLocker integration | — | See Non-goals |

## Functional requirements

Each requirement has an ID that code, tests and commits should reference (for example `feat(FR-CC-2): ...`).

**Accounts and consent (FR-AC)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-AC-1 | Register and log in with email and password; roles STUDENT, FACULTY, ADMIN | JWT issued; role checked on every protected endpoint |
| FR-AC-2 | Consent screen before any data collection | Consent version and timestamp stored; no GitHub call without it |
| FR-AC-3 | Student can delete all their data | Repos, answers, verdicts removed; audit log keeps only an anonymised deletion event |

**Evidence intake (FR-EV)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-EV-1 | Connect GitHub with read-only OAuth scope | Token stored encrypted; only selected repos are cloned |
| FR-EV-2 | Shallow-clone selected repos into a job workspace | Repos up to 50 MB processed; larger ones rejected with a message |
| FR-EV-3 | Upload PDF certificates and project reports | Text extracted; stored as evidence type CERTIFICATE or REPORT, never above level 1 |
| FR-EV-4 | Record authorship per file from git history | Files with under 30% of lines by the student are excluded from CodeViva |

**ClaimCheck (FR-CC)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-CC-1 | Student enters claims: skill + level (Beginner, Intermediate, Advanced) | Free text is normalised to a skill ID from the skill list; the mapping is shown to the student |
| FR-CC-2 | Detect skill usage with rule-based analyzers (tree-sitter, manifests, imports, SQL files) | Each match stores file, line range, rule ID and evidence level 1–3 |
| FR-CC-3 | Show per-claim evidence list with links to file and lines | Claims with no match show "No evidence found", never "False" |
| FR-CC-4 | LLM drafts a one-paragraph explanation from stored matches only | Explanation cites only rule IDs and files present in the matches |

**CodeViva (FR-CV)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-CV-1 | Generate 3–5 questions per claim from the student-authored code snippets | Each question stores the snippet hash it was built from; no two students get the same question set |
| FR-CV-2 | Timed text answers (default 3 minutes per question) | Late answers stored but flagged |
| FR-CV-3 | Grade each answer against a 0–3 rubric; grader must quote the answer text it relied on | Output validated against a JSON schema; invalid output retried once, then sent to faculty |
| FR-CV-4 | One modify task per claim: a change request with hidden tests | Student submits a patch; tests run in the sandbox; pass or fail stored with logs |
| FR-CV-5 | Practice mode with no effect on verdicts | Clearly labelled; separate storage flag |

**EvidenceCard (FR-EC)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-EC-1 | Compute verdict, point estimate and interval by the rules in "AI pipeline and scoring rules" | Same inputs always give the same output (deterministic code, no LLM) |
| FR-EC-2 | Show evidence list, viva results, test results and limits on one card | Every number on the card links to its source record |
| FR-EC-3 | Flag for review when the interval is wide or signals conflict | Flagged cards appear in the faculty queue |
| FR-EC-4 | Student can request review with a reason | Request logged; card shows "Under review" |

**Faculty review (FR-FR)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-FR-1 | Queue of flagged cards and appeals, oldest first | Shows claim, evidence, answers, grader quotes and test logs |
| FR-FR-2 | Confirm or override the verdict with a mandatory note | Override stored beside the system verdict; both kept for evaluation |
| FR-FR-3 | Blind double-marking mode for a sample of answers | Faculty do not see the LLM grade while marking |
| FR-FR-4 | Append-only audit log of every verdict change | Who, what, when, old and new value |

**P1 features (FR-P1)**

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR-SG-1 | SkillGraph: 40–60 skills with prerequisite edges, rendered with Cytoscape.js | Nodes coloured by verdict; clicking a node opens its EvidenceCard |
| FR-TB-1 | TaskBridge: gap report for a chosen role profile | Lists missing or weak skills ordered by graph prerequisites |
| FR-TB-2 | TaskBridge: generate practice challenges with tests | Only challenges whose reference solution passes the tests are shown |
| FR-LP-1 | LiveProof: public badge page per Supported skill | Shows skill, verdict, date, evidence summary; no raw code without student opt-in |
| FR-LP-2 | LiveProof: verifier requests a re-check; student must accept | New 5–7 minute viva with fresh questions + one modify task; badge updates to Re-verified, Not re-verified or Declined |
| FR-OB-1 | Export Supported skills as Open Badges 3.0 JSON | Validates against the 1EdTech JSON schema |

## Architecture

Three services and one database, deployed together with Docker Compose. Scoring lives in the backend so the LLM can never set a verdict.

> Figure: SkillProof architecture · 3 services, 1 database, 3 external dependencies (diagram in the source Claude Doc)

The React app calls only the Spring Boot backend. The backend owns the database and computes verdicts; it sends analysis jobs to the FastAPI AI service, which alone talks to GitHub, the LLM API and the sandbox runner. GitHub OAuth sign-in runs through the backend; cloning runs in the AI service with the stored read-only token.

| Layer | Technology |
| --- | --- |
| Frontend | React (Vite, TypeScript), React Router, TanStack Query, Cytoscape.js, Recharts |
| Backend | Java 21, Spring Boot 3, Spring Security (JWT), Spring Data JPA, Flyway |
| AI service | Python 3.11, FastAPI, Pydantic, tree-sitter, GitPython, sentence-transformers, scikit-learn, SciPy, NetworkX |
| Database | MySQL 8 |
| Sandbox | Docker containers with no network (Judge0 optional) |
| Testing | JUnit 5, Testcontainers, pytest, Playwright (end-to-end smoke) |

## Data model

MySQL holds all state; Flyway migrations own the schema. Every table has `id` (BIGINT), `created_at` and `updated_at`; those are omitted below.

| Table | Key fields | Notes |
| --- | --- | --- |
| `users` | email, password_hash, role, name, usn | role ∈ STUDENT, FACULTY, ADMIN |
| `consents` | user_id, version, scope, granted_at, revoked_at | Required before evidence intake |
| `skills` | code, name, taxonomy_source, taxonomy_id, category | Seeded list of 40–60 skills |
| `skill_edges` | from_skill_id, to_skill_id, type | type = PREREQUISITE or RELATED (P1) |
| `claims` | user_id, skill_id, claimed_level, raw_text, status | status = PENDING, ASSESSED, UNDER_REVIEW |
| `repositories` | user_id, github_full_name, default_branch, head_sha, size_kb, ingested_at | Only repos the student selected |
| `evidence_items` | claim_id, repo_id, type, file_path, line_start, line_end, rule_id, level, authored_share | type = CODE, MANIFEST, CERTIFICATE, REPORT |
| `viva_sessions` | user_id, claim_id, mode, started_at, finished_at | mode = ASSESSED, PRACTICE, LIVEPROOF |
| `viva_questions` | session_id, evidence_item_id, snippet_hash, prompt_text, rubric_json, time_limit_s | One row per question |
| `viva_answers` | question_id, answer_text, submitted_at, late, llm_score, llm_quote, llm_rationale, faculty_score | faculty_score filled during double-marking |
| `modify_tasks` | session_id, evidence_item_id, instruction, test_bundle_ref, patch_text, passed, run_log_ref | Tests run in sandbox |
| `verdicts` | claim_id, state, point_estimate, ci_low, ci_high, needs_review, inputs_hash, computed_at | state = SUPPORTED, WEAK, INSUFFICIENT |
| `reviews` | verdict_id, reviewer_id, action, new_state, note | action = CONFIRM, OVERRIDE |
| `appeals` | verdict_id, user_id, reason, status | Student review requests |
| `badges` (P1) | verdict_id, public_slug, status, last_verified_at, ob3_json | status = ACTIVE, RE_VERIFIED, NOT_RE_VERIFIED, DECLINED |
| `recheck_requests` (P1) | badge_id, requester_email, status, viva_session_id | Student must accept |
| `audit_log` | actor_id, entity, entity_id, action, old_value_json, new_value_json, at | Append-only |
| `llm_calls` | purpose, model, prompt_hash, input_tokens, output_tokens, latency_ms, schema_valid | For cost and reliability reporting |

## API surface

The React app talks only to Spring Boot (`/api/v1`, JWT). Spring Boot calls the FastAPI AI service (`/ai/v1`) over the internal network with a shared service token; the AI service never talks to the browser or the database directly.

**Public backend API (Spring Boot)**

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Any | Account and JWT |
| POST | `/consents` | Student | Record consent |
| GET | `/github/oauth/start`, `/github/oauth/callback` | Student | Read-only OAuth |
| GET / POST | `/repos` | Student | List GitHub repos; select repos to ingest |
| POST | `/uploads` | Student | Certificate or report PDF |
| GET / POST | `/claims` | Student | List and create claims |
| POST | `/claims/{id}/analyze` | Student | Start ClaimCheck job; returns job ID |
| GET | `/jobs/{id}` | Student | Job status |
| GET | `/claims/{id}/evidence` | Student, Faculty | Evidence list |
| POST | `/claims/{id}/viva` | Student | Start a viva session (ASSESSED or PRACTICE) |
| POST | `/viva/{sessionId}/answers` | Student | Submit an answer |
| POST | `/viva/{sessionId}/modify` | Student | Submit a patch for the modify task |
| GET | `/claims/{id}/card` | Student, Faculty | EvidenceCard |
| POST | `/verdicts/{id}/appeal` | Student | Request review |
| GET | `/review/queue` | Faculty | Flagged cards and appeals |
| POST | `/review/{verdictId}` | Faculty | Confirm or override with note |
| GET | `/admin/export` | Admin | Anonymised evaluation CSV |
| GET | `/badges/{slug}` (P1) | Public | Badge page data |
| POST | `/badges/{slug}/recheck` (P1) | Public | Request re-check (student must accept) |

**Internal AI service API (FastAPI)**

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/ai/v1/ingest` | Clone repo at a SHA, compute authorship per file |
| POST | `/ai/v1/claimcheck` | Run analyzers for a skill; return evidence items |
| POST | `/ai/v1/normalize-claim` | Map free text to a skill ID (embeddings + list) |
| POST | `/ai/v1/viva/questions` | Generate questions from snippets |
| POST | `/ai/v1/viva/grade` | Grade one answer; schema-validated JSON |
| POST | `/ai/v1/modify/task` | Generate a change request + hidden tests; verify the reference patch passes |
| POST | `/ai/v1/modify/run` | Apply student patch and run tests in the sandbox |
| POST | `/ai/v1/explain` | Rephrase stored facts into a short explanation |

Long-running calls return `202` with a job ID; Spring Boot polls or receives a callback.

## AI pipeline and scoring rules

Scoring is plain, deterministic code; the LLM only generates questions, grades single answers against a rubric, and rephrases stored facts.

**Evidence ladder**

| Level | Meaning | Source |
| --- | --- | --- |
| 0 | Claim only | Student input |
| 1 | Mentioned (manifest, certificate, report) | ClaimCheck |
| 2 | Used in student-authored code | ClaimCheck |
| 3 | Used non-trivially (rule-defined, e.g. custom hooks, joins + transactions, tests) | ClaimCheck |
| 4 | Explained (viva mean score at least 2 of 3) | CodeViva |
| 5 | Modified under test (modify task passed) | CodeViva |

**Viva rubric (per answer, 0–3)**: 0 = wrong or off-topic; 1 = vague, no reference to the code; 2 = correct and refers to the code; 3 = correct, refers to the code, and explains a trade-off or consequence.

**Verdict computation (EvidenceCard)**

Each observation k gives a score x between 0 and 1: the code evidence counts once (max level ÷ 3), each viva answer once (score ÷ 3), and the modify task twice (1 if passed, 0 if failed). With S the sum of scores and F the sum of (1 − score):

```latex
\theta \sim \mathrm{Beta}(1 + S,\; 1 + F), \qquad \hat{p} = \frac{1 + S}{2 + S + F}
```

The interval is the 90% credible interval of that Beta distribution (`scipy.stats.beta.ppf(0.05)` and `ppf(0.95)`). More observations narrow it.

| Rule | Condition | Result |
| --- | --- | --- |
| R1 | Max code evidence level below 2, or fewer than 3 observations | INSUFFICIENT |
| R2 | Interval lower bound at or above the threshold for the claimed level (Beginner 0.50, Intermediate 0.60, Advanced 0.70) | SUPPORTED |
| R3 | Otherwise | WEAK |
| F1 | Interval width above 0.35 | needs_review = true |
| F2 | Viva mean at least 2 but modify task failed, or the reverse | needs_review = true |
| F3 | Any grader output failed schema validation or quote check | needs_review = true |

Thresholds and the 0.35 width are starting values; tune them on the pilot and record the final values in config, not code.

**LLM guardrails**

- Grading runs at temperature 0, one answer per call, with output validated against a JSON schema (`score`, `quote`, `rationale`).
- The `quote` must be an exact substring of the student's answer; if not, the grade is rejected and flagged (F3).
- Questions must cite the snippet's file and line range; questions without a valid reference are discarded.
- Prompts are versioned files in the repo; each `llm_calls` row stores the prompt hash.
- Only code snippets and answer text are sent to the LLM, under pseudonymous IDs; never names, emails or USNs.
- The LLM never sees or outputs the verdict state.

## Non-functional requirements

Privacy and fairness carry the most weight, because SkillProof stores student code, answers and judgements about them.

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-1 | Privacy (DPDP Act 2023, Rules 2025) | Explicit, versioned consent; purpose stated on the consent screen; data minimisation; deletion on request (FR-AC-3) |
| NFR-2 | Privacy | Nothing is shared outside the institution without the student's opt-in; badge pages hide code by default |
| NFR-3 | Security | Passwords hashed with BCrypt; GitHub tokens encrypted at rest (AES-GCM, key from environment); secrets only via environment variables, never committed |
| NFR-4 | Security | Role checks on every endpoint; AI service reachable only on the internal Docker network |
| NFR-5 | Sandbox | Student patches and tests run in Docker with no network, CPU and memory limits (1 CPU, 512 MB), 30-second timeout, read-only base image |
| NFR-6 | Fairness | No AI-code detection; verdicts describe evidence, never intent; every verdict can be appealed |
| NFR-7 | Reproducibility | Same inputs give the same verdict (`inputs_hash` stored); prompts and thresholds versioned |
| NFR-8 | Performance | ClaimCheck on a 50 MB repo finishes in under 2 minutes; viva question generation under 20 seconds per claim; grading under 10 seconds per answer |
| NFR-9 | Reliability | LLM failures degrade to "needs review", never to a wrong verdict; cached questions used if the API is down |
| NFR-10 | Cost | LLM calls logged with tokens; a per-student daily cap set in config |
| NFR-11 | Accessibility | Text answers always allowed; keyboard navigable; timers can be extended by faculty |
| NFR-12 | Deployment | One `docker compose up` brings up frontend, backend, AI service, MySQL and sandbox runner on a college server or a single VM |
| NFR-13 | Quality | Backend JUnit + AI-service pytest coverage at least 70% for scoring and analyzers; CI runs tests on every push |

## Milestones

The plan follows the deck's 16 relative weeks, with two gates: design freeze at the end of week 5 and all P0 features integrated by the end of week 10.

> Figure: SkillProof build plan · 16 weeks, 2 gates (diagram in the source Claude Doc)

P1 work (SkillGraph, TaskBridge, LiveProof, Open Badges export) starts only after the MVP gate. The pilot runs inside Testing, from week 12, so its results are ready for the final report.

## Evaluation plan and open questions

The pilot compares SkillProof's verdicts and grades with two faculty raters on 20–30 consenting students.

1. Recruit students; record consent; each declares 3–5 claims and connects repos.
2. Two faculty rate each claim independently (Supported, Weak, Insufficient) from the same evidence, without seeing SkillProof's output.
3. Students take assessed vivas; faculty blind-double-mark at least 100 answers (FR-FR-3).
4. Compute M1–M3 with a script in `eval/` (scikit-learn `cohen_kappa_score`, weighted for ordinal grades; Spearman; interval coverage).
5. Run SUS with students and faculty (M5).
6. Report every number, including the ones below target, with examples of disagreements.

**Open questions**

- Which hosted LLM and budget will the department approve?
- ESCO or Lightcast as the skill list source? (Lightcast's open taxonomy needs an API account.)
- Where will the college server or VM run, and who administers it?
- Will faculty time be available for about 100 double-marked answers?
- Is an ethics or department approval needed for the student pilot?
- Final verdict thresholds after the pilot calibration.
