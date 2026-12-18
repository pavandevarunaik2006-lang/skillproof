import { describe, expect, it } from "vitest";
import type { PublicBadge } from "./m4";
import { toOpenBadge } from "./openBadge";

const badge = {
  slug: "abc",
  skillName: "React",
  holderName: null,
  claimedLevel: "INTERMEDIATE",
  verdict: "SUPPORTED",
  status: "ACTIVE",
  issuedAt: "2026-12-18T09:00:00Z",
  lastVerifiedAt: null,
  stillCurrent: true,
  rulesVersion: "rules-v1",
  evidence: { estimate: 0.83, ciLow: 0.66, ciHigh: 0.94 },
  rechecks: [],
} as unknown as PublicBadge;

describe("toOpenBadge (FR-OB-1)", () => {
  it("is an OpenBadgeCredential pointing back at the public page", () => {
    const credential = toOpenBadge(badge, "https://sp.example");
    expect(credential.type).toEqual(["VerifiableCredential", "OpenBadgeCredential"]);
    expect(credential["@context"][1]).toContain("ob/v3p0");
    expect(credential.id).toBe("https://sp.example/badge/abc");
    expect(credential.credentialSubject.achievement.type).toEqual(["Achievement"]);
    expect(credential.validFrom).toBe("2026-12-18T09:00:00Z");
  });

  it("leaves the name out unless the holder typed one, and never includes an email", () => {
    const credential = toOpenBadge(badge, "https://sp.example");
    expect("name" in credential.credentialSubject).toBe(false);
    expect(JSON.stringify(credential)).not.toMatch(/@[a-z]+\./i);
  });
});
