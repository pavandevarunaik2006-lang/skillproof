import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../lib/auth";
import DemoPage from "./DemoPage";

function renderDemo() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/demo"]}>
        <AuthProvider>
          <DemoPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DemoPage", () => {
  it("labels itself as sample data and starts at consent", () => {
    renderDemo();
    expect(screen.getByText("Sample data, not a real student")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Consent" })).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 9")).toBeInTheDocument();
  });

  it("explains each step, with its safeguard, as you move through it", async () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("Step 2 of 9")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(await screen.findByText("Step 3 of 9")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Verdict/ }));
    expect(await screen.findByRole("heading", { level: 3, name: "Verdict" })).toBeInTheDocument();
    expect(screen.getByText(/The language model never sets a verdict/)).toBeInTheDocument();
  });

  it("ends with a way to sign up", async () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Share a badge/ }));
    expect(await screen.findByText("Step 9 of 9")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create a student account" })).toHaveAttribute("href", "/signup");
  });
});
