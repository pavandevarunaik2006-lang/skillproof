import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../../lib/api";
import type { EvidenceList } from "../../lib/intake";
import { pollInterval, type VivaView } from "../../lib/viva";
import { mockApi, renderAt, student } from "../../test/render";
import ClaimDetailPage from "./ClaimDetailPage";
import VivaPage, { formatClock } from "./VivaPage";

const FORBIDDEN = ["false", "cheat", "fake", "plagiar"];

const base: VivaView = {
  id: 3,
  claimId: 7,
  skillName: "Spring Boot",
  mode: "ASSESSED",
  status: "READY",
  error: null,
  questionCount: 3,
  answeredCount: 0,
  current: {
    id: 31,
    position: 1,
    text: "Why does get() throw NotFound instead of returning null?",
    filePath: "src/OrderController.java",
    lineStart: 42,
    lineEnd: 44,
    snippet: "@GetMapping\npublic OrderView get(long id) {\n  return find(id);\n}",
    snippetStart: 40,
    timeLimitS: 180,
    deadline: "2026-12-08T10:03:00Z",
    secondsLeft: 180,
  },
  modify: null,
  results: [],
  startedAt: "2026-12-08T10:00:00Z",
  finishedAt: null,
};

beforeEach(() => tokenStore.set("test-token"));
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

function openViva(view: VivaView, extra: Record<string, unknown> = {}) {
  const calls = mockApi({ "GET /me": student(), "GET /viva/3": view, ...extra });
  renderAt("/app/viva/3", "/app/viva/:id", <VivaPage />);
  return calls;
}

function noIntentWords() {
  const text = document.body.textContent!.toLowerCase();
  for (const word of FORBIDDEN) expect(text).not.toContain(word);
}

describe("formatClock", () => {
  it.each([
    [180, "3:00"],
    [61, "1:01"],
    [9, "0:09"],
    [0, "0:00"],
  ])("%i seconds reads %s", (seconds, text) => expect(formatClock(seconds)).toBe(text));
});

describe("pollInterval", () => {
  it.each<[string, Partial<VivaView>, number | false]>([
    ["preparing", { status: "PREPARING" }, 1500],
    ["answering", {}, false],
    ["tests running", { current: null, modify: { status: "RUNNING" } as VivaView["modify"] }, 2000],
    ["grades pending", { status: "FINISHED", current: null, results: [{ gradeStatus: "PENDING" }] as VivaView["results"] }, 2000],
    ["all graded", { status: "FINISHED", current: null, results: [{ gradeStatus: "GRADED" }] as VivaView["results"] }, false],
  ])("%s", (_, change, expected) => expect(pollInterval({ ...base, ...change })).toBe(expected));
});

describe("VivaPage", () => {
  it("shows the question, the code it is about and a plain-text timer", async () => {
    openViva(base);

    expect(await screen.findByRole("heading", { name: "Question 1 of 3" })).toBeInTheDocument();
    expect(screen.getByLabelText(base.current!.text)).toBeInTheDocument();
    expect(screen.getByLabelText(/the question is about lines 42 to 44/)).toBeInTheDocument();
    expect(screen.getByText("3:00")).toBeInTheDocument();
    expect(screen.getByText("Assessed")).toBeInTheDocument();
    expect(document.querySelector("canvas")).toBeNull();
    noIntentWords();
  });

  it("submits the answer for the current question", async () => {
    const user = userEvent.setup();
    const calls = openViva(base, { "POST /viva/3/answers": { ...base, answeredCount: 1, current: { ...base.current!, id: 32, position: 2 } } });

    await user.type(await screen.findByLabelText(base.current!.text), "It keeps callers from handling null.");
    await user.click(screen.getByRole("button", { name: "Submit answer" }));

    expect(await screen.findByRole("heading", { name: "Question 2 of 3" })).toBeInTheDocument();
    const post = calls.find((c) => c.key === "POST /viva/3/answers")!;
    expect(JSON.parse(post.init.body as string)).toEqual({ questionId: 31, answer: "It keeps callers from handling null." });
  });

  it("still accepts an answer after time is up, and says it will be late", async () => {
    openViva({ ...base, current: { ...base.current!, secondsLeft: 0 } });

    expect(await screen.findByText(/will be marked as late/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit answer" })).toBeEnabled();
  });

  it("labels practice vivas clearly", async () => {
    openViva({ ...base, mode: "PRACTICE" });
    expect(await screen.findByText("Practice: does not affect your verdict")).toBeInTheDocument();
  });

  it("explains an unavailable modify task neutrally", async () => {
    openViva({
      ...base,
      current: null,
      answeredCount: 3,
      modify: { status: "UNAVAILABLE", unavailableReason: "This file type has no test runner yet." } as VivaView["modify"],
    });

    expect(await screen.findByText(/This does not count against you/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finish viva" })).toBeEnabled();
    noIntentWords();
  });

  it("lets the student edit the file and run the hidden tests", async () => {
    const user = userEvent.setup();
    const ready = {
      ...base,
      current: null,
      answeredCount: 3,
      modify: { status: "READY", filePath: "calc.py", instruction: "Add sp_double.", original: "x = 1\n" } as VivaView["modify"],
    };
    const calls = openViva(ready, { "POST /viva/3/modify": { ...ready, modify: { ...ready.modify!, status: "RUNNING" } } });

    const editor = await screen.findByLabelText(/calc.py: edit the whole file/);
    expect(editor).toHaveValue("x = 1\n");
    await user.type(editor, "def sp_double(v): return 2 * v");
    await user.click(screen.getByRole("button", { name: "Run the hidden tests" }));

    await waitFor(() => expect(calls.some((c) => c.key === "POST /viva/3/modify")).toBe(true));
    const body = JSON.parse(calls.find((c) => c.key === "POST /viva/3/modify")!.init.body as string);
    expect(body.content).toBe("x = 1\ndef sp_double(v): return 2 * v");
  });

  it("shows per-answer feedback with the rubric, the quote, late answers and faculty marking", async () => {
    openViva({
      ...base,
      status: "FINISHED",
      current: null,
      answeredCount: 3,
      results: [
        { questionId: 31, position: 1, question: "Why?", filePath: "a.java", lineStart: 1, lineEnd: 2, answer: "It avoids null. Callers stay simple.", late: false, gradeStatus: "GRADED", score: 3, quote: "It avoids null.", rationale: "Names a consequence." },
        { questionId: 32, position: 2, question: "What if?", filePath: "a.java", lineStart: 3, lineEnd: 4, answer: "Not sure", late: true, gradeStatus: "GRADED", score: 1, quote: "Not sure", rationale: "Vague." },
        { questionId: 33, position: 3, question: "How?", filePath: "a.java", lineStart: 5, lineEnd: 6, answer: "Some text", late: false, gradeStatus: "FLAGGED", score: null, quote: null, rationale: null },
      ],
      modify: { status: "DONE", passed: false, summary: "Some hidden tests did not pass.", output: null } as VivaView["modify"],
    });

    expect(await screen.findByText(/3 of 3 · Correct, refers to the code, and explains a trade-off/)).toBeInTheDocument();
    expect(screen.getByText("It avoids null.", { selector: "mark" })).toBeInTheDocument();
    expect(screen.getByText("Submitted after the time limit")).toBeInTheDocument();
    expect(screen.getByText("Sent to faculty for marking")).toBeInTheDocument();
    expect(screen.getByText("Tests did not pass")).toBeInTheDocument();
    expect(screen.queryByText("Test output")).toBeNull();
  });
});

describe("CodeViva on the claim page", () => {
  const evidence: EvidenceList = {
    claim: { id: 7, skillCode: "SB", skillName: "Spring Boot", level: "INTERMEDIATE", rawText: "spring", status: "PENDING", evidenceCount: 1, maxLevel: 3, analyzedAt: "2026-12-08T00:00:00Z", createdAt: "2026-12-01T00:00:00Z" },
    explanation: null,
    explanationFallback: false,
    items: [],
  };

  it("starts an assessed viva and opens it", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      "GET /me": student(),
      "GET /claims/7/evidence": evidence,
      "GET /claims/7/viva": [],
      "POST /claims/7/viva": { sessionId: 3, jobId: 9 },
    });
    renderAt("/app/claims/7", "/app/claims/:id", <ClaimDetailPage />);

    await user.click(await screen.findByRole("button", { name: "Start assessed viva" }));

    expect(await screen.findByText("viva page")).toBeInTheDocument();
    expect(JSON.parse(calls.find((c) => c.key === "POST /claims/7/viva")!.init.body as string)).toEqual({ mode: "ASSESSED" });
  });

  it("offers only practice once the assessed viva is finished", async () => {
    mockApi({
      "GET /me": student(),
      "GET /claims/7/evidence": evidence,
      "GET /claims/7/viva": [{ id: 3, mode: "ASSESSED", status: "FINISHED", startedAt: "2026-12-08T10:00:00Z", finishedAt: "2026-12-08T10:20:00Z" }],
    });
    renderAt("/app/claims/7", "/app/claims/:id", <ClaimDetailPage />);

    const section = await screen.findByRole("region", { name: "CodeViva" });
    expect(await within(section).findByText("Finished")).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Start assessed viva" })).toBeNull();
    expect(within(section).getByRole("button", { name: "Practice viva" })).toBeInTheDocument();
  });
});
