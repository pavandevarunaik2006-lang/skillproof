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

describe("LandingPage without WebGL (jsdom has none)", () => {
  it("still shows every section as real text", () => {
    renderLanding();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Skills, proven by the code you wrote.");
    for (const name of [/resumes list skills/i, /one verification chain/i, /built around/i, /each piece exists/i, /dpdp/i, /four-person team/i]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("gives the 3D hero a text equivalent and renders no canvas", () => {
    const { container } = renderLanding();

    expect(screen.getByText(/rotating constellation of glowing skill nodes/i)).toBeInTheDocument();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("has a keyboard skip link to the main content", () => {
    renderLanding();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
  });
});
