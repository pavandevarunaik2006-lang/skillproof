import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../../lib/api";
import type { EvidenceList } from "../../lib/intake";
import type { CardView, MarkItem, QueueItem, ReviewDetail } from "../../lib/review";
import { mockApi, renderAt, student } from "../../test/render";
import ClaimDetailPage, { studentLink } from "./ClaimDetailPage";
import MarkingPage from "./MarkingPage";
import ReviewDetailPage from "./ReviewDetailPage";
import ReviewQueuePage from "./ReviewQueuePage";
import YourDataPage from "./YourDataPage";

const FORBIDDEN = ["false", "cheat", "fake", "plagiar", "dishonest"];

const faculty = {
  user: { id: 9, email: "f@example.edu", name: "Faculty", role: "FACULTY" },
  consentGranted: false,
  consentVersion: "1.0",
};

const card: CardView = {
  claimId: 7,
  skillName: "SQL",
  claimedLevel: "INTERMEDIATE",
  status: "UNDER_REVIEW",
  verdict: {
    id: 500,
    systemState: "WEAK",
    state: "WEAK",
    pointEstimate: 0.75,
    ciLow: 0.4793,
    ciHigh: 0.94662,
    threshold: 0.6,
    ladderLevel: 5,
    needsReview: true,
    reasons: ["R3_INTERVAL_BELOW_THRESHOLD", "F1_WIDE_INTERVAL"],
    rulesVersion: "rules-v1",
    inputsHash: "a".repeat(64),
    computedAt: "2026-12-08T10:00:00Z",
  },
  observations: [
    { kind: "CODE", score: 1, sourceId: 900 },
    { kind: "VIVA_ANSWER", score: 0.66667, sourceId: 80 },
    { kind: "MODIFY_TASK", score: 1, sourceId: 60 },
    { kind: "MODIFY_TASK", score: 1, sourceId: 60 },
  ],
  sessionId: 30,
  answers: [
    { answerId: 80, position: 1, question: "Why a JOIN?", filePath: "db.py", lineStart: 3, lineEnd: 9, score: 2, scoredBy: "LLM", late: false },
  ],
  modify: { taskId: 60, status: "DONE", runStatus: "passed", summary: "All hidden tests passed" },
  review: null,
  appeal: null,
  canAppeal: true,
};

const evidence: EvidenceList = {
  claim: {
    id: 7, skillCode: "sql", skillName: "SQL", level: "INTERMEDIATE", rawText: "sql", status: "UNDER_REVIEW",
    evidenceCount: 1, maxLevel: 3, analyzedAt: "2026-12-08T09:00:00Z",
  },
  explanation: null,
  explanationFallback: false,
  items: [
    {
      id: 900, type: "CODE", source: "asha/shop", filePath: "db.py", lineStart: 3, lineEnd: 9, ruleId: "SQL-JOIN-TX",
      level: 3, authoredShare: 0.9, belowAuthorshipThreshold: false, url: null,
    },
  ],
} as unknown as EvidenceList;

beforeEach(() => tokenStore.set("test-token"));
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

function noIntentWords() {
  const text = document.body.textContent!.toLowerCase();
  for (const word of FORBIDDEN) expect(text).not.toContain(word);
}

describe("studentLink", () => {
  it.each([
    [{ kind: "CODE", score: 1, sourceId: 900 }, "#evidence-900"],
    [{ kind: "VIVA_ANSWER", score: 0.67, sourceId: 80 }, "/app/viva/30#answer-1"],
    [{ kind: "MODIFY_TASK", score: 1, sourceId: 60 }, "/app/viva/30#modify-result"],
    [{ kind: "VIVA_ANSWER", score: 0.67, sourceId: 999 }, undefined],
    [{ kind: "CODE", score: 1, sourceId: null }, undefined],
    // The API leaves null fields out: no code found means no sourceId at all.
    [{ kind: "CODE", score: 0 }, undefined],
  ] as const)("%o -> %s", (observation, href) => {
    expect(studentLink(card, observation)).toBe(href);
  });
});

describe("EvidenceCard on the claim page (FR-EC-2, FR-EC-4)", () => {
  function openClaim(view: CardView, extra: Record<string, unknown> = {}) {
    const calls = mockApi({
      "GET /me": student(),
      "GET /claims/7/evidence": evidence,
      "GET /claims/7/card": view,
      "GET /claims/7/viva": [],
      ...extra,
    });
    renderAt("/app/claims/7", "/app/claims/:id", <ClaimDetailPage />);
    return calls;
  }

  it("shows the verdict, the reasons in plain words, linked observations and the limits", async () => {
    openClaim(card);

    await screen.findByText("Ladder 5 · Modified under test");
    const region = screen.getByRole("region", { name: "EvidenceCard" });
    expect(region).toHaveTextContent("Weak evidence");
    expect(region).toHaveTextContent("Under review");
    expect(region).toHaveTextContent("Ladder 5 · Modified under test");
    expect(region).toHaveTextContent("below the threshold for the level you claimed");
    expect(screen.getByRole("img", { name: /Estimate 0.75, 90% interval 0.48 to 0.95, threshold 0.60/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Evidence #900" })).toHaveAttribute("href", "#evidence-900");
    expect(screen.getByRole("link", { name: "Answer #80" })).toHaveAttribute("href", "/app/viva/30#answer-1");
    expect(screen.getAllByRole("link", { name: "Test run #60" })).toHaveLength(2);
    expect(region).toHaveTextContent("never means the claim is");
    expect(document.getElementById("evidence-900")).not.toBeNull();
  });

  it("never uses intent words, even for an insufficient verdict", async () => {
    openClaim({
      ...card,
      verdict: { ...card.verdict!, state: "INSUFFICIENT", systemState: "INSUFFICIENT", reasons: ["R1_NO_STUDENT_CODE", "R1_FEW_OBSERVATIONS"] },
    });

    await screen.findByText(/No code you wrote that uses this skill/);
    expect(screen.getByText("Insufficient evidence")).toBeInTheDocument();
    // "never means the claim is false" is the one allowed use, in the limits text
    const text = document.body.textContent!.toLowerCase().replace("never means the claim is false", "");
    for (const word of FORBIDDEN) expect(text).not.toContain(word);
  });

  it("says no code was found, instead of a broken link, when an observation has no source", async () => {
    openClaim({ ...card, observations: [{ kind: "CODE", score: 0 }] });

    expect(await screen.findByText("No code found yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Evidence #/ })).toBeNull();
  });

  it("sends a request for review only with a reason of 20 characters or more", async () => {
    const calls = openClaim(card, {
      "POST /verdicts/500/appeal": { id: 70, status: "OPEN", reason: "x", createdAt: "2026-12-08T11:00:00Z", resolvedAt: null },
    });
    const user = userEvent.setup();

    const box = await screen.findByLabelText("Request a review by faculty");
    const send = screen.getByRole("button", { name: "Request review" });
    await user.type(box, "too short");
    expect(send).toBeDisabled();
    await user.type(box, " - the timeout was the sandbox");
    await user.click(send);

    await waitFor(() => expect(calls.some((c) => c.key === "POST /verdicts/500/appeal")).toBe(true));
    const body = JSON.parse(calls.find((c) => c.key === "POST /verdicts/500/appeal")!.init.body as string);
    expect(body.reason).toBe("too short - the timeout was the sandbox");
  });

  it("shows a faculty decision beside the system verdict and hides the form once appealed", async () => {
    openClaim({
      ...card,
      canAppeal: false,
      verdict: { ...card.verdict!, state: "SUPPORTED" },
      review: { action: "OVERRIDE", newState: "SUPPORTED", note: "Explained well in person.", at: "2026-12-09T10:00:00Z" },
      appeal: { id: 70, status: "RESOLVED", reason: "Please look again.", createdAt: "2026-12-08T11:00:00Z", resolvedAt: "2026-12-09T10:00:00Z" },
    });

    expect(await screen.findByText(/changed the system verdict \(Weak evidence\) to Supported/)).toBeInTheDocument();
    expect(screen.getByText("Explained well in person.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Request a review by faculty")).not.toBeInTheDocument();
  });

  it("explains an empty card before ClaimCheck has run", async () => {
    openClaim({ ...card, verdict: null, observations: [], answers: [], modify: null, canAppeal: false });

    expect(await screen.findByText(/No verdict yet/)).toBeInTheDocument();
  });
});

const queueItem: QueueItem = {
  verdictId: 500,
  claimId: 7,
  studentRef: "Student 3f2a9c1d",
  skillName: "SQL",
  claimedLevel: "INTERMEDIATE",
  state: "WEAK",
  ciLow: 0.4793,
  ciHigh: 0.94662,
  why: ["FLAGGED", "APPEAL"],
  appealReason: "Please look again.",
  waitingSince: "2026-12-08T10:00:00Z",
};

describe("faculty review (FR-FR-1, FR-FR-2)", () => {
  it("lists the queue with pseudonyms and links to each review", async () => {
    mockApi({ "GET /me": faculty, "GET /review/queue": [queueItem] });
    renderAt("/app/review", "/app/review", <ReviewQueuePage />);

    expect(await screen.findByText("Student 3f2a9c1d")).toBeInTheDocument();
    expect(screen.getByText("Student request")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Review Student 3f2a9c1d, SQL/ })).toHaveAttribute("href", "/app/review/500");
    expect(screen.getByRole("navigation", { name: "App sections" })).toHaveTextContent("Double-marking");
  });

  it("sends students away from faculty pages", async () => {
    mockApi({ "GET /me": student(), "GET /review/queue": [] });
    renderAt("/app/review", "/app/review", <ReviewQueuePage />);

    await waitFor(() => expect(screen.queryByText("Review queue")).not.toBeInTheDocument());
  });

  const detail: ReviewDetail = {
    studentRef: "Student 3f2a9c1d",
    latest: true,
    card,
    verdict: card.verdict!,
    timeExtensionS: 0,
    answers: [
      {
        answerId: 81, position: 1, question: "Why commit here?", filePath: "db.py", lineStart: 3, lineEnd: 4,
        snippet: "conn.commit()", snippetStart: 3, answer: "So both rows are saved together.", late: false,
        gradeStatus: "FLAGGED", llmScore: null, llmQuote: null, llmRationale: null,
        gradeNote: "The quote was not in the answer.", facultyScore: null,
      },
    ],
    modify: {
      taskId: 60, status: "DONE", filePath: "db.py", instruction: "Add a rollback.", patch: "--- a/db.py\n+++ b/db.py",
      runStatus: "passed", summary: "All hidden tests passed", output: "2 passed", logRef: "task-60/run.log", unavailableReason: null,
    },
    history: [],
    openAppeal: { id: 70, status: "OPEN", reason: "Please look again.", createdAt: "2026-12-08T11:00:00Z", resolvedAt: null },
  };

  function openDetail(extra: Record<string, unknown> = {}) {
    const calls = mockApi({
      "GET /me": faculty,
      "GET /review/verdicts/500": detail,
      "GET /claims/7/evidence": evidence,
      ...extra,
    });
    renderAt("/app/review/500", "/app/review/:id", <ReviewDetailPage />);
    return calls;
  }

  it("shows the request, test output and patch that students do not see", async () => {
    openDetail();

    expect(await screen.findByText("Please look again.")).toBeInTheDocument();
    expect(screen.getByText("2 passed")).toBeInTheDocument();
    expect(screen.getByText(/Why it was flagged: The quote was not in the answer./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Answer #80" })).toHaveAttribute("href", "#answer-detail-80");
  });

  it("needs a note before a decision and posts confirm without a new state", async () => {
    const calls = openDetail({
      "POST /review/verdicts/500/decision": { reviewId: 600, action: "CONFIRM", newState: "WEAK", note: "n", at: "2026-12-09T10:00:00Z" },
    });
    const user = userEvent.setup();

    const save = await screen.findByRole("button", { name: "Save decision" });
    await user.type(screen.getByLabelText(/Note \(required/), "short");
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText(/Note \(required/), " but now long enough");
    await user.click(save);

    await waitFor(() => expect(calls.some((c) => c.key === "POST /review/verdicts/500/decision")).toBe(true));
    const body = JSON.parse(calls.find((c) => c.key === "POST /review/verdicts/500/decision")!.init.body as string);
    expect(body).toEqual({ action: "CONFIRM", note: "short but now long enough" });
  });

  it("posts an override with the chosen state", async () => {
    const calls = openDetail({
      "POST /review/verdicts/500/decision": { reviewId: 600, action: "OVERRIDE", newState: "SUPPORTED", note: "n", at: "2026-12-09T10:00:00Z" },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Override"));
    await user.selectOptions(screen.getByLabelText("New verdict"), "SUPPORTED");
    await user.type(screen.getByLabelText(/Note \(required/), "Strong explanation in person.");
    await user.click(screen.getByRole("button", { name: "Save decision" }));

    await waitFor(() => expect(calls.some((c) => c.key === "POST /review/verdicts/500/decision")).toBe(true));
    const body = JSON.parse(calls.find((c) => c.key === "POST /review/verdicts/500/decision")!.init.body as string);
    expect(body).toEqual({ action: "OVERRIDE", newState: "SUPPORTED", note: "Strong explanation in person." });
  });

  it("scores a flagged answer on the rubric", async () => {
    const calls = openDetail({ "POST /review/answers/81/score": detail });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText(/2 · Correct and refers to the code/));
    await user.click(screen.getByRole("button", { name: "Save score" }));

    await waitFor(() => expect(calls.some((c) => c.key === "POST /review/answers/81/score")).toBe(true));
    expect(JSON.parse(calls.find((c) => c.key === "POST /review/answers/81/score")!.init.body as string)).toEqual({ score: 2 });
  });

  it("adds time to an open viva from the queue page (NFR-11)", async () => {
    const calls = mockApi({
      "GET /me": faculty,
      "GET /review/queue": [],
      "POST /review/vivas/31/extend-time": { timeExtensionS: 300 },
    });
    renderAt("/app/review", "/app/review", <ReviewQueuePage />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Viva number"), "31");
    await user.click(screen.getByRole("button", { name: "Add time" }));

    expect(await screen.findByText("Viva 31 now has 5 extra minutes per question.")).toBeInTheDocument();
    expect(JSON.parse(calls.find((c) => c.key === "POST /review/vivas/31/extend-time")!.init.body as string))
      .toEqual({ seconds: 300 });
  });
});

describe("blind double-marking (FR-FR-3)", () => {
  const item: MarkItem = {
    answerId: 80, skillName: "SQL", question: "Why a JOIN?", filePath: "db.py", lineStart: 3, lineEnd: 4,
    snippet: "SELECT *\nFROM a JOIN b", snippetStart: 3, answer: "To combine orders with users.",
  };
  const stats = { markedByYou: 4, answersMarkedOnce: 10, answersMarkedTwice: 3, marksPerAnswer: 2 };

  it("shows the answer without any grade and posts the mark", async () => {
    const calls = mockApi({
      "GET /me": faculty,
      "GET /marking/next": item,
      "GET /marking/stats": stats,
      "POST /marking/answers/80": { ...stats, markedByYou: 5 },
    });
    renderAt("/app/marking", "/app/marking", <MarkingPage />);
    const user = userEvent.setup();

    expect(await screen.findByText("To combine orders with users.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/grader|\d \/ 3/i);
    await user.click(screen.getByLabelText(/3 · Correct, refers to the code/));
    await user.click(screen.getByRole("button", { name: "Save and show the next answer" }));

    await waitFor(() => expect(calls.some((c) => c.key === "POST /marking/answers/80")).toBe(true));
    expect(JSON.parse(calls.find((c) => c.key === "POST /marking/answers/80")!.init.body as string))
      .toEqual({ score: 3, note: "" });
  });

  it("says when nothing is left to mark", async () => {
    mockApi({ "GET /me": faculty, "GET /marking/next": undefined, "GET /marking/stats": stats });
    renderAt("/app/marking", "/app/marking", <MarkingPage />);

    expect(await screen.findByText("Nothing left to mark")).toBeInTheDocument();
  });
});

describe("Your data (FR-AC-3)", () => {
  it("deletes only after DELETE is typed, then signs out", async () => {
    const calls = mockApi({
      "GET /me": student(false),
      "DELETE /me/data": { repositories: 2, claims: 1, vivas: 1, filesNotRemoved: 0 },
    });
    renderAt("/app/data", "/app/data", <YourDataPage />);
    const user = userEvent.setup();

    // reachable without consent: deleting must never depend on it
    const button = await screen.findByRole("button", { name: "Delete all my data" });
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "delete");
    expect(button).toBeDisabled();
    await user.clear(screen.getByLabelText("Type DELETE to confirm"));
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await user.click(button);

    await waitFor(() => expect(tokenStore.get()).toBeNull());
    expect(JSON.parse(calls.find((c) => c.key === "DELETE /me/data")!.init.body as string)).toEqual({ confirm: "DELETE" });
    noIntentWords();
  });
});
