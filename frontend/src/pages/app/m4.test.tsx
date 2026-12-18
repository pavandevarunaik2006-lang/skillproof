import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../../lib/api";
import type { ChallengeView, GapView, MyBadge, PublicBadge, SkillGraph } from "../../lib/m4";
import { mockApi, renderAt, student } from "../../test/render";
import PublicBadgePage from "../PublicBadgePage";
import BadgesPage from "./BadgesPage";
import { ChallengePage, SkillChallengesPage } from "./ChallengesPage";
import SkillGraphPage from "./SkillGraphPage";
import TaskBridgePage from "./TaskBridgePage";

vi.mock("cytoscape", () => {
  // A small stand-in: every collection method returns another collection, so the page's
  // highlighting code runs without a canvas.
  const collection = (): Record<string, unknown> => {
    const c: Record<string, unknown> = { length: 0, forEach: vi.fn() };
    for (const m of ["addClass", "removeClass", "union", "predecessors", "successors", "closedNeighborhood", "unselect", "select"]) {
      c[m] = vi.fn(() => collection());
    }
    return c;
  };
  return {
    default: vi.fn(() => ({
      on: vi.fn(),
      destroy: vi.fn(),
      batch: (fn: () => void) => fn(),
      elements: collection,
      nodes: collection,
      getElementById: collection,
      layout: () => ({ run: vi.fn() }),
      animate: vi.fn(),
      zoom: () => 1,
      fit: vi.fn(),
      width: () => 800,
      height: () => 600,
    })),
  };
});

const FORBIDDEN = ["false", "cheat", "fake", "plagiar", "dishonest", "fail"];

function noIntentWords() {
  const text = document.body.textContent!.toLowerCase();
  for (const word of FORBIDDEN) expect(text).not.toContain(word);
}

beforeEach(() => tokenStore.set("test-token"));
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

const graph: SkillGraph = {
  nodes: [
    { id: 1, code: "java", name: "Java", category: "language", state: "SUPPORTED", claimId: 7, claimedLevel: "INTERMEDIATE" },
    { id: 2, code: "spring-boot", name: "Spring Boot", category: "framework", state: "INSUFFICIENT", claimId: 8, claimedLevel: "BEGINNER" },
    { id: 3, code: "sql", name: "SQL", category: "data", state: null, claimId: null, claimedLevel: null },
  ],
  edges: [{ from: 1, to: 2, type: "PREREQUISITE" }],
};

describe("SkillGraph (FR-SG-1)", () => {
  it("lists every skill with its state and prerequisites as text", async () => {
    mockApi({ "GET /me": student(), "GET /skills/graph": graph });
    renderAt("/app/skills", "/app/skills", <SkillGraphPage />);

    await screen.findByText("Builds on Java");
    expect(screen.getByRole("img", { name: /Skill graph drawing/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Spring Boot" })).toHaveAttribute("href", "/app/claims/8");
    expect(screen.getByText("Insufficient evidence")).toBeInTheDocument();
    expect(screen.getByText("Not claimed (1)")).toBeInTheDocument();
    noIntentWords();
  });
});

const gap: GapView = {
  roleCode: "backend-developer",
  roleName: "Backend developer",
  language: "java",
  met: 1,
  total: 3,
  items: [
    { item: { skillId: 1, code: "java", name: "Java", minLevel: "INTERMEDIATE", status: "MET", claimId: 7, depth: 0, waitsFor: [] }, challengeLanguage: "java", readyChallenges: 0 },
    { item: { skillId: 3, code: "sql", name: "SQL", minLevel: "INTERMEDIATE", status: "NOT_CLAIMED", claimId: null, depth: 0, waitsFor: [] }, challengeLanguage: "python", readyChallenges: 2 },
    { item: { skillId: 2, code: "spring-boot", name: "Spring Boot", minLevel: "INTERMEDIATE", status: "NO_EVIDENCE", claimId: 8, depth: 1, waitsFor: ["sql"] }, challengeLanguage: null, readyChallenges: 0 },
  ],
};

describe("TaskBridge (FR-TB-1, FR-TB-2)", () => {
  it("shows the gap report in order, with practice links only where challenges exist", async () => {
    mockApi({
      "GET /me": student(),
      "GET /taskbridge/roles": [{ code: "backend-developer", name: "Backend developer", language: "java", skillCount: 3 }],
      "GET /taskbridge/roles/backend-developer/gap": gap,
    });
    renderAt("/app/taskbridge", "/app/taskbridge", <TaskBridgePage />);

    await screen.findByText("Backend developer: 1 of 3 skills met");
    expect(screen.getByRole("link", { name: "Practise (2 ready)" })).toHaveAttribute("href", "/app/taskbridge/skills/sql?language=python");
    expect(screen.getByText("Comes after: SQL")).toBeInTheDocument();
    expect(screen.getByText("Not enough evidence yet")).toBeInTheDocument();
    expect(screen.getByText("No practice task for this skill yet")).toBeInTheDocument();
    noIntentWords();
  });

  it("asks for a new challenge and says it is being checked", async () => {
    const calls = mockApi({
      "GET /me": student(),
      "GET /taskbridge/skills/sql/challenges?language=python": {
        skillCode: "sql", skillName: "SQL", language: "python", generating: false, canRequestMore: true,
        challenges: [{ id: 4, title: "Top customers", status: "READY" }],
      },
      "POST /taskbridge/skills/sql/challenges": { challengeId: 5, jobId: 90 },
    });
    renderAt("/app/taskbridge/skills/sql?language=python", "/app/taskbridge/skills/:code", <SkillChallengesPage />);

    await userEvent.click(await screen.findByRole("button", { name: "New challenge" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /taskbridge/skills/sql/challenges")).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.key.startsWith("POST"))!.init.body))).toEqual({ language: "python" });
    expect(screen.getByRole("link", { name: "Top customers" })).toHaveAttribute("href", "/app/taskbridge/challenges/4");
  });

  it("runs the hidden tests on the edited code and words results as practice", async () => {
    const challenge: ChallengeView = {
      id: 4, skillCode: "sql", skillName: "SQL", language: "python", title: "Top customers",
      statement: "Write top_customers.", filePath: "reports.py", starter: "def top_customers(conn, n):\n    return []\n",
      attempts: [{ id: 1, status: "DONE", runStatus: "failed", passed: false, output: null, createdAt: "2026-12-17T10:00:00Z" }],
    };
    const calls = mockApi({
      "GET /me": student(),
      "GET /taskbridge/challenges/4": challenge,
      "POST /taskbridge/challenges/4/attempts": { attemptId: 2, jobId: 91 },
    });
    renderAt("/app/taskbridge/challenges/4", "/app/taskbridge/challenges/:id", <ChallengePage />);

    const editor = await screen.findByLabelText("reports.py");
    expect(editor).toHaveValue(challenge.starter);
    expect(screen.getByText("Some hidden tests did not pass yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Run hidden tests" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /taskbridge/challenges/4/attempts")).toBe(true));
    expect(screen.getByText(/never change your EvidenceCards/)).toBeInTheDocument();
  });
});

const myBadge: MyBadge = {
  id: 60, slug: "slug-abc", claimId: 7, skillName: "Java", holderName: null, status: "ACTIVE",
  issuedAt: "2026-12-10T10:00:00Z", lastVerifiedAt: "2026-12-10T10:00:00Z", stillCurrent: true,
  requests: [{ id: 80, requesterEmail: "hr@example.com", status: "PENDING", result: null, sessionId: null, requestedAt: "2026-12-16T10:00:00Z", closedAt: null }],
};

describe("LiveProof badges (FR-LP-1, FR-LP-2)", () => {
  it("offers badges only for Supported skills and lets the student accept a re-check", async () => {
    const calls = mockApi({
      "GET /me": student(),
      "GET /skills/graph": { ...graph, nodes: [...graph.nodes, { id: 4, code: "sql", name: "SQL", category: "data", state: "SUPPORTED", claimId: 9, claimedLevel: "BEGINNER" }] },
      "GET /badges": [myBadge],
      "POST /recheck-requests/80/accept": { requestId: 80, sessionId: 500, jobId: 1 },
    });
    renderAt("/app/badges", "/app/badges", <BadgesPage />);

    await screen.findByText(/hr@example.com/);
    // Java already has a current badge; Spring Boot is not Supported.
    expect(await screen.findByRole("radio", { name: "SQL" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Java" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Spring Boot" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Accept and start" }));
    await screen.findByText("viva page");
    expect(calls.some((c) => c.key === "POST /recheck-requests/80/accept")).toBe(true);
  });

  it("shows a public summary without code, and sends a re-check request", async () => {
    const badge: PublicBadge = {
      slug: "slug-abc", skillName: "Java", holderName: "Asha", claimedLevel: "INTERMEDIATE", verdict: "SUPPORTED",
      status: "NOT_RE_VERIFIED", issuedAt: "2026-12-10T10:00:00Z", lastVerifiedAt: "2026-12-10T10:00:00Z", stillCurrent: true,
      rulesVersion: "rules-v1",
      evidence: { ladderLevel: 5, estimate: 0.8, ciLow: 0.7, ciHigh: 0.9, codeItems: 3, maxCodeLevel: 3, documents: 0, vivaAnswersCounted: 4, vivaMeanScore: 2.5, modifyTaskPassed: true },
      rechecks: [{ requestedAt: "2026-12-12T10:00:00Z", status: "COMPLETED", result: "NOT_RE_VERIFIED", closedAt: "2026-12-12T11:00:00Z" }],
    };
    tokenStore.clear();
    const calls = mockApi({ "GET /public/badges/slug-abc": badge, "POST /public/badges/slug-abc/recheck": undefined });
    renderAt("/badge/slug-abc", "/badge/:slug", <PublicBadgePage />);

    await screen.findByText("Asha, claimed at Intermediate level");
    expect(screen.getByText("Not re-verified at the last re-check")).toBeInTheDocument();
    expect(screen.getByText("4, average 2.5 of 3")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\.java|\.py|@/);
    noIntentWords();

    await userEvent.type(screen.getByLabelText("Your email"), "hr@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Request re-check" }));
    await screen.findByText(/Request sent/);
    expect(JSON.parse(String(calls.find((c) => c.key.startsWith("POST"))!.init.body))).toEqual({ email: "hr@example.com" });
  });
});
