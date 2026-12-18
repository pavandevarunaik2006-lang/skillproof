import type { PublicBadge } from "./m4";

const LEVEL = { BEGINNER: "beginner", INTERMEDIATE: "intermediate", ADVANCED: "advanced" } as const;

/**
 * FR-OB-1: the badge as an Open Badges 3.0 OpenBadgeCredential (a W3C Verifiable Credential).
 * It is unsigned: the public badge URL is the verification route, and a signing key would be a
 * deployment secret. Only what the public page already shows goes in; no email, code or paths.
 */
export function toOpenBadge(badge: PublicBadge, origin: string) {
  const url = `${origin}/badge/${badge.slug}`;
  const level = LEVEL[badge.claimedLevel];
  return {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
    ],
    id: url,
    type: ["VerifiableCredential", "OpenBadgeCredential"],
    name: `${badge.skillName} (${level}), evidence-verified`,
    issuer: {
      id: origin,
      type: ["Profile"],
      name: "SkillProof, Srinivas Institute of Technology",
      url: origin,
    },
    validFrom: badge.issuedAt,
    credentialSubject: {
      type: ["AchievementSubject"],
      ...(badge.holderName ? { name: badge.holderName } : {}),
      achievement: {
        id: `${origin}/skills/${encodeURIComponent(badge.skillName)}/${badge.claimedLevel.toLowerCase()}`,
        type: ["Achievement"],
        achievementType: "Competency",
        name: `${badge.skillName}, ${level}`,
        description:
          `Supported by evidence at the ${level} level: the holder's own code, a timed viva on that code ` +
          `and a code change checked by tests, scored by published rules (${badge.rulesVersion}).`,
        criteria: {
          narrative:
            `The 90% interval of the evidence score lies above the ${level} threshold. ` +
            `Estimate ${badge.evidence.estimate.toFixed(2)}, interval ${badge.evidence.ciLow.toFixed(2)}–${badge.evidence.ciHigh.toFixed(2)}.`,
        },
      },
    },
    evidence: [
      {
        id: url,
        type: ["Evidence"],
        name: "Public verification record",
        description: "Live page with the verdict, evidence summary and re-check history. Anyone can request a re-check.",
      },
    ],
  };
}

export function downloadOpenBadge(badge: PublicBadge, origin = window.location.origin) {
  const blob = new Blob([JSON.stringify(toOpenBadge(badge, origin), null, 2)], { type: "application/ld+json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `skillproof-${badge.skillName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-openbadge.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
