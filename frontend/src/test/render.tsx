/** Shared helpers for page tests: a fetch mock keyed by "METHOD /path" and a router with providers. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import { ToastProvider } from "../design";
import { AuthProvider } from "../lib/auth";

export type Handler = (init: RequestInit) => unknown;

export const student = (consentGranted = true) => ({
  user: { id: 1, email: "s@example.edu", name: "Student", role: "STUDENT" },
  consentGranted,
  consentVersion: "1.0",
});

export function mockApi(routes: Record<string, Handler | unknown>) {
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

export function renderAt(path: string, pattern: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path={pattern} element={page} />
              <Route path="/app/evidence" element={<p>evidence page</p>} />
              {pattern !== "/app/viva/:id" && <Route path="/app/viva/:id" element={<p>viva page</p>} />}
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
