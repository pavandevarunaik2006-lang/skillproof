import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "../lib/api";
import { mockApi, renderAt } from "../test/render";
import { documentProblem } from "./app/EvidencePage";
import SignInPage from "./auth/SignInPage";

afterEach(() => {
  vi.unstubAllGlobals();
  tokenStore.clear();
});

describe("documentProblem", () => {
  const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type });

  it.each([
    ["accepts a small PDF", file("cert.pdf", "application/pdf", 2048), null],
    ["accepts a .pdf with no type", file("cert.pdf", "", 2048), null],
    ["refuses other formats", file("cert.png", "image/png", 2048), "cert.png is not a PDF. Choose a PDF file."],
    ["refuses an empty file", file("empty.pdf", "application/pdf", 0), "empty.pdf is empty."],
    ["refuses files over 10 MB", file("big.pdf", "application/pdf", 11 * 1024 * 1024), "big.pdf is 11.0 MB; the limit is 10 MB."],
  ])("%s", (_name, input, expected) => {
    expect(documentProblem(input)).toBe(expected);
  });
});

describe("SignInPage validation", () => {
  it("explains empty and malformed fields without calling the server", async () => {
    const calls = mockApi({});
    renderAt("/signin", "/signin", <SignInPage />);
    const submit = await screen.findByRole("button", { name: "Sign in" });

    await userEvent.click(submit);
    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");

    await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
    await userEvent.click(submit);
    expect(screen.getByText(/Enter an email like/)).toBeInTheDocument();
    expect(calls.some((c) => c.key.startsWith("POST /auth"))).toBe(false);
  });
});
