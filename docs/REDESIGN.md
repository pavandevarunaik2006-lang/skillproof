# SkillProof frontend redesign: audit and plan

Branch: `redesign` (from `m4-p1-features`). Backend APIs, auth, roles and privacy rules are unchanged.

## 1. Current frontend architecture

- React 19 + Vite + TypeScript, Tailwind v4 with tokens in `src/design/tokens.css` exposed through `@theme` in `index.css`.
- Routing: React Router 8, every page lazy-loaded from `App.tsx`; the whole app is wrapped in a Motion `AnimatePresence` fade on every route change.
- Data: TanStack Query hooks per area in `src/lib/` (`intake`, `viva`, `review`, `m4`); `api.ts` is a thin fetch wrapper that maps RFC 9457 problems to `ApiError`. Jobs are polled with `useJob`.
- Auth: JWT in `sessionStorage`, `AuthProvider` loads `/me`. Role gates live in `AppLayout` (`studentOnly`, `staffOnly`, consent gate).
- Layout: one `AppLayout` for every app page: site header, a row of underline tabs, an `h1`, an intro paragraph and a vertical stack of `Section` cards. `AuthLayout` centres one card.
- Design components: `Badge`, `Button` (gradient pill with a "magnetic" pointer effect), `Card`, `GlassPanel`, `DataTable`, `IntervalBar`, `Modal`, `Stat`, `Tabs`, `Toast`, `VerdictPill`.
- Landing: a Three.js constellation (r3f, drei, postprocessing), GSAP, Lenis smooth scrolling, staggered word reveals and tilt cards.
- Tests: Vitest + Testing Library for pages (132 tests), Playwright smoke test against Docker Compose.

## 2. Problems with the current visual design

1. **The generic kit.** Navy background, cyan-to-violet gradients on buttons, text and borders, glass panels, a glowing 3D constellation and animated gradient borders. None of it says anything about skills, code or evidence.
2. **Every page has the same shape.** Title, grey intro, then a stack of identical rounded cards. The viva, the review desk, the evidence list and the badge page all look alike, so nothing signals what kind of work each screen is for.
3. **Navigation does not scale.** Eight top tabs that wrap on small screens, no notion of sections, no indication of where work is waiting (re-check requests, flagged cards).
4. **The student home is empty.** It greets the user, shows the consent state and a static list of steps. A student cannot see their claims, their evidence strength or what to do next.
5. **The core artefacts are under-designed.** The EvidenceCard is a stack of badges, a bar and lists with equal weight; the verdict does not lead. Evidence rows are a plain table where the code location is the least visible thing. The public badge looks like any other card.
6. **Typography has no voice.** Space Grotesk + Inter at default settings; uppercase tracked labels; headings too large for data screens.
7. **Motion and 3D cost more than they give.** About 1 MB of 3D code for a decorative hero, page fades on every navigation in the app, magnetic buttons, tilt cards.
8. **Inconsistencies.** Form controls are styled inline in each page with different heights and paddings; selects, radios and textareas differ between pages; links use three styles.

## 3. Design direction: "the evidence record"

SkillProof is an instrument for checking claims against proof. The interface should feel like a well-kept academic record: precise, quiet, readable, with the evidence itself (code, lines, scores, intervals) as the visual material.

**Palette** (light is the default; a matching dark theme stays).

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#F5F6F8` | `#0F1217` |
| Surface | `#FFFFFF` | `#161A21` |
| Ink | `#171B24` | `#E7EAF0` |
| Muted ink | `#535C6B` | `#9CA5B4` |
| Rule (borders) | `#DCE0E6` | `#29303B` |
| Accent, "record blue" | `#2346C0` | `#8AA4FF` |
| Highlighter (evidence marks) | `#FFE37A` | `#5C4A12` |
| Supported / Weak / Insufficient | `#1B7A4B` / `#94570A` / `#59626F` | `#52C48C` / `#E0A548` / `#9CA5B4` |

Insufficient stays neutral grey, never red (principle 3).

**Type.** IBM Plex Sans for the interface (technical, legible, not the Inter default); IBM Plex Mono for code, file paths and every number that is a measurement; Source Serif 4 only for documents meant to be read as records: landing headings and the public LiveProof badge. Sentence case everywhere; no tracked uppercase labels.

**Shape.** 6 px radius for controls, 8 px for panels, square status tags (not pills). Panels separated by 1 px rules, not shadows; shadows only on overlays. Density close to GitHub/Linear: 14 px base text in the app, 15–16 px on reading pages.

**Signature elements** (the one place to be bold):
- **The evidence ladder**: a six-step meter (0 claim only … 5 modified under test) used wherever a claim appears.
- **The interval instrument**: the 90 % interval drawn as a measured scale with ticks, the estimate and the threshold for the claimed level, so "how sure" is as visible as "what".
- **Highlighter marks** on the exact code lines and answer quotes the system relied on.

**Layout.** A left sidebar app shell (sections: Verify, Grow, Share for students; Review for faculty) with a compact top bar and breadcrumbs. Each module gets a layout suited to its job:
- Dashboard: claims table with ladder and verdict, a setup checklist and actions waiting for the student.
- Claim: two columns, verdict record on the left, evidence and viva on the right.
- CodeViva: full-screen exam mode with no sidebar, the code beside the question and a plain timer.
- Review desk: queue table with filters; detail page split into evidence on the left and the decision panel pinned on the right.
- Skill graph: full-width canvas with a side panel for the selected skill.
- LiveProof public page: a certificate-like record with a verification block.

**Motion.** No page transitions inside the app. Motion only answers an action (menu, drawer, toast, expanding a row). The landing page has one sequence: the example verification fills in once on load (off with reduced motion).

## 4. Technology changes

| Change | Why |
| --- | --- |
| Remove `three`, `@react-three/*`, `postprocessing`, `gsap`, `lenis` | Decorative only; about 1 MB of JavaScript; replaced by real product visuals. |
| Remove the magnetic button, tilt cards, word stagger and route fades | Motion without information; app screens must be calm. |
| Add `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, `@fontsource-variable/source-serif-4` | Self-hosted fonts (no third-party requests), OFL licensed. |
| Add `lucide-react` | One consistent, tree-shaken icon set for navigation and states instead of ad-hoc inline SVGs. |
| Keep React Query, React Router, Tailwind v4, Motion (overlays only), Cytoscape | They work; no reason to churn. |
| New shared form controls (`Input`, `Textarea`, `Select`, `Field`, `RadioCard`) | One height, focus ring and error style across every form. |

## 5. Page-by-page plan (in implementation order)

1. **Design system**: new tokens and themes, fonts, `Button`, `Tag`, `Panel`, `DataTable`, form controls, `EmptyState`, `Skeleton`, `EvidenceLadder`, `IntervalScale`, `Highlight`; the `/design` page shows them all.
2. **App shell**: sidebar navigation with section groups and counts of waiting items, top bar with breadcrumbs, account menu with theme and sign-out, mobile drawer.
3. **Student dashboard**: setup checklist from real state (consent, sources, claims), claims table with ladder and verdict, the next action per claim, pending re-check requests.
4. **Evidence workspace**: sources page (GitHub repositories and documents) and the claim page with the EvidenceCard record, evidence list with code locations first, ClaimCheck run state and the viva panel.
5. **CodeViva**: exam mode layout, code with highlighted lines beside the question, timer, step indicator, modify editor, results with highlighted quotes.
6. **Skill graph**: full-width canvas, legend, selected-skill panel, text list.
7. **TaskBridge**: role picker, gap path in learning order, challenge list and challenge workspace.
8. **LiveProof**: badges management with request inbox, and the public certificate page.
9. **Faculty**: dashboard (queue size, oldest item, marking stats), review queue, review desk with pinned decision panel, blind marking.
10. **Landing, sign-in, sign-up, consent**: product-first landing built from real components with example data clearly marked as an example; calm account screens.
11. **Verification**: all tests, typecheck, build, the e2e test's selectors, rendered pages at desktop and mobile widths in both themes.

No number shown anywhere is invented: dashboards show only counts the API returns; landing figures keep their cited sources.
