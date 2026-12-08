import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke test of the whole stack (frontend, backend, MySQL, AI service with the fake LLM):
 * a student signs up, consents, claims a skill, runs ClaimCheck and reads the EvidenceCard;
 * faculty see the review queue; the student deletes all their data (FR-AC-1..3, FR-CC-1..3, FR-EC-2).
 * No GitHub: the card must say "Insufficient evidence", never anything about intent.
 */
const email = `e2e-${Date.now()}@example.edu`;
const password = "e2e-password-123";

async function signIn(page: Page, who: string, secret: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(who);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a student goes from sign-up to an EvidenceCard and then deletes everything", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("E2E Student");
  await page.getByLabel("College email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/consent$/);
  await page.getByLabel(/I have read this and agree/).check();
  await page.getByRole("button", { name: "Give consent" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/claims");
  await page.getByLabel("Skill").fill("python");
  await page.getByRole("button", { name: "Find skill" }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Add claim" }).click();
  await page.getByRole("link", { name: "Python" }).first().click();

  await page.getByRole("button", { name: "Run ClaimCheck" }).click();
  const card = page.getByRole("region", { name: "EvidenceCard" });
  await expect(card).toContainText("Insufficient evidence");
  await expect(card).toContainText("fewer than 3 pieces of evidence");
  const text = (await card.innerText()).toLowerCase().replace("never means the claim is false", "");
  for (const word of ["false", "cheat", "fake", "plagiar"]) expect(text).not.toContain(word);

  await page.getByRole("link", { name: "Your data" }).click();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await expect(page).toHaveURL(/\/$/);

  await signIn(page, email, password);
  await expect(page.getByRole("alert")).toBeVisible();
});

test("faculty see the review queue and double-marking", async ({ page }) => {
  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@skillproof.local";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "change-me-admin-password";
  await signIn(page, adminEmail, adminPassword);
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Review queue" }).first().click();
  await expect(page.getByRole("heading", { name: "Review queue" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();

  await page.getByRole("link", { name: "Double-marking" }).first().click();
  await expect(page.getByRole("heading", { name: "Double-marking" })).toBeVisible();
});
