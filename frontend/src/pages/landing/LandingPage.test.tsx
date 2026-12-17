import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../lib/auth";
import LandingPage from "./LandingPage";

function renderLanding() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LandingPage", () => {
  it("still shows every section as real text", () => {
    renderLanding();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Skills, proven by the code you wrote.");
    for (const name of [/resumes list skills/i, /one verification chain/i, /built around/i, /each piece exists/i, /dpdp/i, /four-person team/i]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("shows the product in the hero, labelled as sample data, with no canvas", () => {
    const { container } = renderLanding();

    const example = screen.getByRole("figure", { name: /^Example EvidenceCard/ });
    expect(example).toHaveTextContent("Sample data, not a real student");
    expect(screen.getByRole("img", { name: /Estimate 0.83, 90% interval 0.66 to 0.94, threshold 0.60/ })).toBeInTheDocument();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("names a source next to every figure", () => {
    renderLanding();
    expect(screen.getAllByText(/^Source: /)).toHaveLength(3);
  });

  it("has a keyboard skip link to the main content", () => {
    renderLanding();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
  });
});
