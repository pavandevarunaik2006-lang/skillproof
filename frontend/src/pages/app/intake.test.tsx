import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../design";
import { tokenStore } from "../../lib/api";
import { AuthProvider } from "../../lib/auth";
import type { ClaimView, EvidenceList } from "../../lib/intake";
import ClaimDetailPage from "./ClaimDetailPage";
import ClaimsPage from "./ClaimsPage";
import EvidencePage from "./EvidencePage";
import GitHubCallbackPage from "./GitHubCallbackPage";

type Handler = (init: RequestInit) => unknown;

const student = (consentGranted = true) => ({
  user: { id: 1, email: "s@example.edu", name: "Student", role: "STUDENT" },
  consentGranted,
  consentVersion: "1.0",
});

function mockApi(routes: Record<string, Handler | unknown>) {
  const calls: { key: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const key = `${init.method ?? "GET"} ${url.replace("/api/v1", "")}`;
      calls.push({ key, init });
      if (!(key in routes)) return new Response(JSON.stringify({ detail: `unmocked ${key}` }), { status: 404 });
      const route = routes[key];
      const body = typeof route === "function" ? (route as Handler)(init) : route;
      return body === undefined ? new Response(null, { status: 204 }) : new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  return calls;
}

function renderAt(path: string, pattern: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path={pattern} element={page} />
              <Route path="/app/evidence" element={<p>evidence page</p>} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const claim: ClaimView = {
  id: 7,
  skillCode: "SPRING_BOOT",
  skillName: "Spring Boot",
  level: "INTERMEDIATE",
  rawText: "spring boot apis",
  status: "PENDING",
  evidenceCount: 0,
  maxLevel: null,
  analyzedAt: null,
  createdAt: "2026-12-01T00:00:00Z",
};

beforeEach(() => tokenStore.set("test-token"));
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe("EvidencePage", () => {
  it("asks for consent before showing any GitHub controls", async () => {
    const calls = mockApi({ "GET /me": student(false) });
    renderAt("/app/evidence", "/app/evidence", <EvidencePage />);

    expect(await screen.findByRole("heading", { name: "Consent needed first" })).toBeInTheDocument();
    expect(calls.some((c) => c.key.startsWith("GET /github"))).toBe(false);
  });

  it("lists selected repositories with their status", async () => {
    mockApi({
      "GET /me": student(),
      "GET /github/status": { configured: true, connected: true, login: "octo" },
      "GET /repos": [
        { id: 3, fullName: "octo/app", defaultBranch: "main", status: "READY", headSha: "abc", sizeKb: 100, ingestedAt: null, lastError: null, filesAnalysed: 12, webUrl: "https://github.com/octo/app" },
      ],
      "GET /repos/available": [],
      "GET /uploads": [],
    });
    renderAt("/app/evidence", "/app/evidence", <EvidencePage />);

    expect(await screen.findByRole("link", { name: "octo/app" })).toHaveAttribute("href", "https://github.com/octo/app");
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByText("octo")).toBeInTheDocument();
  });
});

describe("GitHubCallbackPage", () => {
  it("posts the code and state once, then returns to the evidence page", async () => {
    const calls = mockApi({
      "GET /me": student(),
      "POST /github/oauth/callback": { configured: true, connected: true, login: "octo" },
    });
    renderAt("/app/github/callback?code=abc&state=xyz", "/app/github/callback", <GitHubCallbackPage />);

    expect(await screen.findByText("evidence page")).toBeInTheDocument();
    const posts = calls.filter((c) => c.key === "POST /github/oauth/callback");
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0].init.body as string)).toEqual({ code: "abc", state: "xyz" });
  });
});

describe("ClaimsPage", () => {
  it("matches free text to a catalogue skill and creates the claim", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      "GET /me": student(),
      "GET /claims": [],
      "POST /claims/normalize": {
        text: "spring boot apis",
        confident: true,
        candidates: [{ code: "SPRING_BOOT", name: "Spring Boot", category: "Backend", score: 0.9 }],
      },
      "POST /claims": claim,
    });
    renderAt("/app/claims", "/app/claims", <ClaimsPage />);

    await user.type(await screen.findByLabelText("Skill"), "spring boot apis");
    await user.click(screen.getByRole("button", { name: "Find skill" }));
    expect(await screen.findByRole("radio", { name: /Spring Boot/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Add claim" }));

    await waitFor(() => expect(calls.some((c) => c.key === "POST /claims")).toBe(true));
    const body = JSON.parse(calls.find((c) => c.key === "POST /claims")!.init.body as string);
    expect(body).toEqual({ skillCode: "SPRING_BOOT", level: "INTERMEDIATE", rawText: "spring boot apis" });
  });

  it("does not pre-select a match it is unsure about", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /me": student(),
      "GET /claims": [],
      "POST /claims/normalize": {
        text: "pyton",
        confident: false,
        candidates: [{ code: "PYTHON", name: "Python", category: "Languages", score: 0.4 }],
      },
    });
    renderAt("/app/claims", "/app/claims", <ClaimsPage />);

    await user.type(await screen.findByLabelText("Skill"), "pyton");
    await user.click(screen.getByRole("button", { name: "Find skill" }));
    expect(await screen.findByRole("radio", { name: /Python/ })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add claim" })).toBeDisabled();
  });
});

describe("ClaimDetailPage", () => {
  const forbidden = ["false", "fail", "cheat", "fake"];

  it("shows no evidence neutrally, never as false", async () => {
    const empty: EvidenceList = {
      claim: { ...claim, analyzedAt: "2026-12-02T00:00:00Z" },
      explanation: "No evidence was found for this skill in the selected sources.",
      explanationFallback: true,
      items: [],
    };
    mockApi({ "GET /me": student(), "GET /claims/7/evidence": empty });
    renderAt("/app/claims/7", "/app/claims/:id", <ClaimDetailPage />);

    expect(await screen.findByText(/No evidence found yet in the selected sources/)).toBeInTheDocument();
    const text = document.body.textContent!.toLowerCase();
    for (const word of forbidden) expect(text).not.toContain(word);
  });

  it("links each evidence item to its exact lines and flags code mostly written by others", async () => {
    const found: EvidenceList = {
      claim: { ...claim, analyzedAt: "2026-12-02T00:00:00Z", evidenceCount: 1, maxLevel: 2 },
      explanation: "A REST controller was found.",
      explanationFallback: false,
      items: [
        {
          id: 1,
          type: "CODE",
          source: "octo/app",
          filePath: "src/Api.java",
          lineStart: 10,
          lineEnd: 24,
          ruleId: "SPRING-CONTROLLER",
          level: 2,
          authoredShare: 0.2,
          belowAuthorshipThreshold: true,
          url: "https://github.com/octo/app/blob/abc/src/Api.java#L10-L24",
        },
      ],
    };
    mockApi({ "GET /me": student(), "GET /claims/7/evidence": found });
    renderAt("/app/claims/7", "/app/claims/:id", <ClaimDetailPage />);

    expect(await screen.findByRole("link", { name: "src/Api.java:10–24" })).toHaveAttribute(
      "href",
      "https://github.com/octo/app/blob/abc/src/Api.java#L10-L24",
    );
    expect(screen.getByText(/Mostly written by others/)).toBeInTheDocument();
    expect(screen.getByText("SPRING-CONTROLLER")).toBeInTheDocument();
  });
});
