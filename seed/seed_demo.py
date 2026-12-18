"""Seeds demo accounts and real demo data through the running API (local demos only).

Every number this creates comes from the real pipeline: the public repository is cloned and
analysed by ClaimCheck, the viva is generated and graded by the configured LLM client (the fake
client by default), and verdicts come from EvidenceScorer. Nothing is written to the database
directly. Run it once the backend and AI service are up:

    python seed/seed_demo.py                       # uses http://localhost:8080
    SKILLPROOF_API=http://localhost:3000 python seed/seed_demo.py

It reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment or from .env to create the demo
staff accounts. Running it again is safe: existing accounts, claims and repositories are reused.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API = os.environ.get("SKILLPROOF_API", "http://localhost:8080").rstrip("/") + "/api/v1"
ROOT = Path(__file__).resolve().parent.parent

# Demo accounts. These passwords are public on purpose: use them only on a local or demo server.
DEMO_PASSWORD = "SkillProof-Demo-2026"
STUDENT = {"email": "demo.student@skillproof.test", "name": "Demo Student", "usn": "4SN23CS000"}
FACULTY = {"email": "demo.faculty@skillproof.test", "name": "Demo Faculty", "role": "FACULTY"}
ADMIN = {"email": "demo.admin@skillproof.test", "name": "Demo Admin", "role": "ADMIN"}

# The project's own public repository: real React, Spring Boot, Python and SQL code.
REPO = "pavandevarunaik2006-lang/skillproof"
REPO_LOGIN = "pavandevarunaik2006-lang"

# Claims to make. The last one has no matching code, to show the neutral "Insufficient evidence".
CLAIMS = [
    ("React", "INTERMEDIATE"),
    ("Spring Boot", "INTERMEDIATE"),
    ("Python", "BEGINNER"),
    ("SQL", "INTERMEDIATE"),
    ("Docker", "BEGINNER"),
    ("Kotlin", "BEGINNER"),
]
VIVA_FOR = ["React", "SQL"]

ANSWER = (
    "This code keeps the state in one place and only changes it through the function shown, so the "
    "component re-renders when the value changes. The dependency list and the cleanup stop an old "
    "request from overwriting newer data, which avoids a race condition; the trade-off is an extra "
    "request whenever the input changes, which is acceptable because the data must stay correct."
)


def env(name: str) -> str | None:
    if os.environ.get(name):
        return os.environ[name]
    dotenv = ROOT / ".env"
    if dotenv.exists():
        for line in dotenv.read_text(encoding="utf-8").splitlines():
            if line.startswith(f"{name}="):
                return line.split("=", 1)[1].strip()
    return None


def call(method: str, path: str, body: dict | None = None, token: str | None = None, ok=(200, 201, 202, 204)):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(API + path, data=data, method=method)
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            text = response.read().decode()
            return response.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as e:
        text = e.read().decode()
        payload = json.loads(text) if text.startswith("{") else {"detail": text}
        if e.code in ok:
            return e.code, payload
        return e.code, payload


def login(email: str, password: str) -> str | None:
    status, body = call("POST", "/auth/login", {"email": email, "password": password})
    return body["accessToken"] if status == 200 else None


def step(text: str) -> None:
    print(f"- {text}", flush=True)


def wait_job(job_id: int, token: str, timeout_s: int = 300) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        _, job = call("GET", f"/jobs/{job_id}", token=token)
        if job and job.get("status") in ("DONE", "FAILED"):
            return job
        time.sleep(2)
    return {"status": "TIMEOUT"}


def staff_accounts() -> None:
    admin_email, admin_password = env("ADMIN_EMAIL"), env("ADMIN_PASSWORD")
    admin = login(admin_email, admin_password) if admin_email and admin_password else None
    if not admin:
        step("Skipping staff accounts: could not sign in with ADMIN_EMAIL / ADMIN_PASSWORD")
        return
    for account in (FACULTY, ADMIN):
        status, body = call("POST", "/admin/users", {**account, "password": DEMO_PASSWORD}, admin)
        state = "created" if status in (200, 201) else "already there" if status == 409 else f"error {status}: {body}"
        step(f"{account['role'].lower()} {account['email']}: {state}")


def student_token() -> str:
    call("POST", "/auth/register", {**STUDENT, "password": DEMO_PASSWORD})
    token = login(STUDENT["email"], DEMO_PASSWORD)
    if not token:
        sys.exit("Could not sign in as the demo student.")
    _, consent = call("GET", "/consents/current", token=token)
    if consent and not consent.get("granted"):
        call("POST", "/consents", {"version": consent["version"]}, token)
    step(f"student {STUDENT['email']}: ready, consent granted")
    return token


def add_repo(token: str) -> None:
    _, repos = call("GET", "/repos", token=token)
    if any(r["fullName"].lower() == REPO.lower() and r["status"] == "READY" for r in repos or []):
        step(f"repository {REPO}: already read")
        return
    status, body = call("POST", "/repos/public", {"fullName": REPO, "login": REPO_LOGIN}, token)
    if status != 202:
        sys.exit(f"Could not add {REPO}: {body}")
    job = wait_job(body["jobId"], token)
    step(f"repository {REPO}: {job['status'].lower()}")


def make_claims(token: str) -> dict[str, int]:
    _, existing = call("GET", "/claims", token=token)
    by_name = {c["skillName"]: c["id"] for c in existing or []}
    for name, level in CLAIMS:
        if name in by_name:
            continue
        _, match = call("POST", "/claims/normalize", {"text": name}, token)
        candidates = (match or {}).get("candidates") or []
        if not candidates:
            step(f"claim {name}: no catalogue match, skipped")
            continue
        skill = next((c for c in candidates if c["name"].lower() == name.lower()), candidates[0])
        status, claim = call("POST", "/claims", {"skillCode": skill["code"], "level": level, "rawText": name}, token)
        if status in (200, 201):
            by_name[claim["skillName"]] = claim["id"]
            step(f"claim {claim['skillName']} at {level.lower()}: created")
    return by_name


def analyse(token: str, claims: dict[str, int]) -> None:
    for name, claim_id in claims.items():
        status, body = call("POST", f"/claims/{claim_id}/analyze", None, token)
        if status != 202:
            step(f"ClaimCheck {name}: {body.get('detail', status)}")
            continue
        job = wait_job(body["jobId"], token)
        step(f"ClaimCheck {name}: {job['status'].lower()}")


def viva(token: str, name: str, claim_id: int) -> None:
    _, sessions = call("GET", f"/claims/{claim_id}/viva", token=token)
    if any(s["mode"] == "ASSESSED" and s["status"] == "FINISHED" for s in sessions or []):
        step(f"viva {name}: already finished")
        return
    status, body = call("POST", f"/claims/{claim_id}/viva", {"mode": "ASSESSED"}, token)
    if status not in (200, 201, 202):
        step(f"viva {name}: {body.get('detail', status)}")
        return
    session_id = body["sessionId"]
    if body.get("jobId"):
        wait_job(body["jobId"], token)
    for _ in range(10):
        _, state = call("GET", f"/viva/{session_id}", token=token)
        if not state or state.get("error"):
            step(f"viva {name}: {state and state.get('error')}")
            return
        current = state.get("current")
        if not current:
            break
        call("POST", f"/viva/{session_id}/answers", {"questionId": current["id"], "answer": ANSWER}, token)
        time.sleep(1)
    time.sleep(3)  # grading runs in the background
    status, _ = call("POST", f"/viva/{session_id}/finish", None, token)
    step(f"viva {name}: {'finished' if status in (200, 204) else f'finish returned {status}'}")


def badge(token: str, claims: dict[str, int]) -> None:
    _, badges = call("GET", "/badges", token=token)
    if badges:
        step("badge: already published")
        return
    for name, claim_id in claims.items():
        _, card = call("GET", f"/claims/{claim_id}/card", token=token)
        if card and card.get("verdict") and card["verdict"]["state"] == "SUPPORTED":
            status, made = call("POST", "/badges", {"claimId": claim_id, "holderName": STUDENT["name"]}, token)
            if status in (200, 201):
                step(f"badge for {name}: /badge/{made.get('slug')}")
                return
    step("badge: no Supported claim yet")


def main() -> None:
    print(f"Seeding demo data at {API}")
    staff_accounts()
    token = student_token()
    add_repo(token)
    claims = make_claims(token)
    analyse(token, claims)
    for name in VIVA_FOR:
        if name in claims:
            viva(token, name, claims[name])
    badge(token, claims)
    print(f"\nDone. Sign in with any demo account and the password {DEMO_PASSWORD}:")
    for account in (STUDENT, FACULTY, ADMIN):
        print(f"  {account['email']}")


if __name__ == "__main__":
    main()
