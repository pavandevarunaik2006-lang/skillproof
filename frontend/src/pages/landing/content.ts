/**
 * Landing-page copy and data. Figures come from docs/RESEARCH.md with their source named
 * next to them; nothing here is invented.
 */

export const problemStats = [
  {
    value: 11,
    suffix: "%",
    label: "of people estimate their own skill level accurately before an adaptive test",
    source: "Workera, reported by Business Insider",
  },
  {
    value: 52,
    suffix: " / 114",
    label: "human-written submissions flagged as AI by one detector, which is why SkillProof never uses AI detection",
    source: "Pan et al., 2024",
  },
  {
    value: 70.15,
    decimals: 2,
    suffix: "%",
    label: "BE/BTech employability in India, down from 71.5%",
    source: "India Skills Report 2026",
  },
] as const;

export const chapters = [
  {
    id: "claim",
    step: "01",
    title: "Claim",
    body: "A student declares a skill and a level, such as React at Intermediate, and connects the GitHub repositories they choose, with read-only access.",
  },
  {
    id: "evidence",
    step: "02",
    title: "Evidence",
    body: "ClaimCheck's rule-based analyzers find code the student actually wrote that uses the skill, and rate each match from level 1 (mentioned) to level 3 (used non-trivially).",
  },
  {
    id: "explain",
    step: "03",
    title: "Explain + Modify",
    body: "CodeViva asks 3–5 questions built from that exact code, then one small change request. Hidden tests check the change in a sandbox with no network.",
  },
  {
    id: "verdict",
    step: "04",
    title: "Verdict",
    body: "EvidenceCard combines everything into Supported, Weak or Insufficient evidence, with a 90% interval. Uncertain cases go to faculty, and every verdict can be appealed.",
  },
] as const;

export const features = [
  {
    name: "ClaimCheck",
    release: "MVP",
    body: "Maps each claim to specific files and lines in the student's own code. A claim with no match says \"No evidence found\", never \"false\".",
  },
  {
    name: "CodeViva",
    release: "MVP",
    body: "Timed questions generated from the student's code, graded on a 0–3 rubric. The grader must quote the answer it relied on.",
  },
  {
    name: "EvidenceCard",
    release: "MVP",
    body: "A deterministic Beta-posterior verdict with an interval, the evidence behind it and its limits. No language model sets the result.",
  },
  {
    name: "SkillGraph",
    release: "Release 2",
    body: "A graph of 40–60 computer-science skills and their prerequisites, coloured by verdict, explorable in 3D or 2D.",
  },
  {
    name: "TaskBridge",
    release: "Release 2",
    body: "A gap report for a target role, with practice challenges that are shown only if their reference solution passes the tests.",
  },
  {
    name: "LiveProof",
    release: "Release 2",
    body: "Shareable badges that a recruiter or faculty member can ask to re-check. The student must accept, and takes a fresh short viva.",
  },
] as const;

/** Gap analysis from docs/RESEARCH.md, reduced to the four columns that matter most. */
export const comparison = {
  columns: ["Hiring tests", "AI interviewers", "GitHub scorers", "SkillProof"],
  rows: [
    { capability: "Uses the person's own existing code", values: ["No", "Partial", "Yes", "Yes"] },
    { capability: "Maps each claimed skill to specific evidence", values: ["No", "No", "Partial", "Yes"] },
    { capability: "Tests comprehension of that code", values: ["No", "Partial", "No", "Yes"] },
    { capability: "Asks for a change checked by tests", values: ["No", "No", "No", "Yes"] },
    { capability: "Shows uncertainty and \"insufficient evidence\"", values: ["No", "No", "No", "Yes"] },
    { capability: "Human review of doubtful results", values: ["Partial", "Yes", "No", "Yes"] },
  ],
} as const;

export const promises = [
  { title: "Consent first", body: "Nothing is collected and GitHub is never called until you agree to a versioned consent text." },
  { title: "Read-only access", body: "SkillProof reads only the repositories you pick, and stores the access token encrypted." },
  { title: "No identity to the AI", body: "The language model sees only code and answer text under a pseudonymous ID, never your name, email or USN." },
  { title: "No cheating labels", body: "There is no AI-code detection. Verdicts describe evidence, never intent." },
  { title: "Humans decide", body: "Uncertain or conflicting results go to faculty, and you can appeal any verdict." },
  { title: "Delete everything", body: "You can delete all your data at any time. The audit log keeps only an anonymous record that it happened." },
] as const;
