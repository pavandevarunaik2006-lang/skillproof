import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { IntervalBar } from "./IntervalBar";
import { Tabs } from "./Tabs";
import { VerdictPill, verdictLabel, type VerdictState } from "./VerdictPill";

describe("VerdictPill", () => {
  const states: VerdictState[] = ["SUPPORTED", "WEAK", "INSUFFICIENT", "UNDER_REVIEW"];

  it.each(states)("%s never reads as false, failed or cheating", (state) => {
    render(<VerdictPill state={state} />);
    const text = document.body.textContent!.toLowerCase();
    for (const word of ["false", "fail", "cheat", "fake"]) expect(text).not.toContain(word);
  });

  it("names missing evidence as insufficient evidence", () => {
    expect(verdictLabel("INSUFFICIENT")).toBe("Insufficient evidence");
  });
});

describe("IntervalBar", () => {
  it("describes the estimate, interval and threshold for screen readers", () => {
    render(<IntervalBar point={0.83} low={0.64} high={0.96} threshold={0.6} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("Estimate 0.83, 90% interval 0.64 to 0.96, threshold 0.60");
  });
});

describe("Tabs", () => {
  it("moves between tabs with the arrow keys and shows one panel", async () => {
    const user = userEvent.setup();
    render(
      <Tabs
        label="Demo"
        items={[
          { id: "a", label: "First", content: "Panel A" },
          { id: "b", label: "Second", content: "Panel B" },
        ]}
      />,
    );

    expect(screen.getByRole("tab", { name: "First" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Panel B")).not.toBeVisible();

    await user.click(screen.getByRole("tab", { name: "First" }));
    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: "Second" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Second" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Panel B")).toBeVisible();
  });
});
