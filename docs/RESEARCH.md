# SkillProof — End-to-End Research Report

> Exported from the Claude Doc "SkillProof — End-to-End Research Report" on 2026-12-08. The Claude Doc is the editable original; re-export after changes.


## Executive summary

SkillProof is novel as a combination, not as any single algorithm. No product or paper found combines all four of: linking each skill claim to evidence, testing whether the student understands their own code, showing uncertainty, and routing doubtful cases to faculty, aimed at students and colleges.

**What already exists**

- **Enterprise skill verification is crowded.** Workera, CodeSignal, HackerRank (Chakra AI interviewer, repo tasks), HackerEarth, micro1 and Mercor all verify skills, mostly through tests and AI interviews built for hiring.
- **GitHub scoring is crowded.** GitRoll and Prog.ai score developers from repositories. Many student-built "GitHub analyzers" on GitHub do the same with an LLM.
- **Research already backs the CodeViva idea.** Questions about Learners' Code (QLCs), SIGCSE 2025 "code interviews", Coursera's AI viva and UNSW's automated oral assessment all ask students about their own submissions.
- **The timing is strong.** A July 2026 study (Balepur et al., 54 students) found coding-agent users scored much lower on questions about their own code than chatbot users.

**Where SkillProof is weak as proposed**

- A GitHub skill score alone is not new.
- OwnershipLens overlaps with TRACE (2025), which already uses git blame, commit analysis and code review for student teams.
- AI-generated-code detection is unreliable in published studies, so SkillProof should never use it as proof of cheating.

**Top recommendations**

1. Lead with **CodeViva + ClaimCheck**: "you claimed React; here is your React code; explain it and change it." This is the novelty core.
2. Make **calibrated uncertainty** the second contribution: every verdict carries an interval and a "not enough evidence" state, checked against faculty ratings.
3. Treat AI use as something students **disclose and explain**, not something SkillProof detects.
4. Export verified claims as **Open Badges 3.0** credentials with evidence links, so they can later connect to DigiLocker and APAAR.
5. Run an honest evaluation: about 20–30 consenting students, two faculty raters, and agreement statistics (Cohen's kappa) reported alongside the LLM's.

## SkillProof as proposed

The v2 proposal deck (Srinivas Institute of Technology, CSE, 5th semester, 2026–27; guide Prof. Shreya Shetty) defines seven features. Three are flagships, and the LLM never sets the final score.

| Feature | What it does | Core technique (from the deck) | Flagship |
| --- | --- | --- | --- |
| CodeViva | Explain-and-modify viva on the student's own code | LLM question generation, rubric grading with quoted evidence, tested code changes | Yes |
| ClaimCheck | Checks each claim against what the code really uses | AST/static analysis, small interpretable classifier, LLM-drafted explanation | Yes |
| SkillGraph | Skill dependency graph linking claims to evidence | Embeddings map claims to skills; graph propagation flags gaps | Yes |
| OwnershipLens | Estimates who wrote what in team repos | git blame survival, commit clustering, anomaly flags | No |
| EvidenceCard | Level estimate with interval, evidence and review flag | Weighted Bayesian-style aggregation; LLM only rephrases | No |
| TaskBridge | Role-aligned gap report and verification challenges | Graph gap ranking; LLM challenge variants checked by tests | No |
| SkillDrift | Tracks demonstrated skills over time | Trend and change-point analysis on snapshots | No |

Planned stack: React, Spring Boot, FastAPI AI service, MySQL, GitHub REST API, hosted LLM API, Docker/Judge0 sandbox, 16-week build.

## Existing platforms and products

The market has moved toward "verified skills" in 2025–26, but nearly every product targets employers hiring candidates. None ask students about code they already wrote.

| Category | Product | What it does now | What it does not do (SkillProof's opening) |
| --- | --- | --- | --- |
| Profile network | [LinkedIn Skill Assessments](https://www.linkedin.com/help/learning/answer/a1690529) (retired) | Multiple-choice badges, withdrawn because hirers valued examples of applied skills | Nothing remains; LinkedIn now asks members to tag skills to projects instead |
| Profile network | [LinkedIn Verified AI Skills](https://news.linkedin.com/2026/Verified_Skills) (Jan 2026) | Partner tools (Replit, Lovable, Descript, Relay.app) certify tool proficiency from real usage | Covers only partner AI tools, not a student's own code or general CS skills |
| Enterprise skills intelligence | [Workera](https://www.workera.ai/platform/ai-agent/skills-assessments) | Adaptive AI assessments, proctoring (Jul 2026), human "Score Appeal" review (Sep 2025) | Tests generic skills; does not examine the person's own projects |
| Hiring assessments | [CodeSignal](https://codesignal.com/products) | Validated assessments, AI Interviewer, I-O psychology rubrics | Job-candidate screening; questions are not generated from the candidate's repository |
| Hiring assessments | [HackerRank](https://www.hackerrank.com/blog/how-hackerrank-is-rebuilding-developer-hiring-for-the-agentic-era/) | Chakra AI interviewer (GA Oct 2026), 159 repo tasks, session replay | Repo tasks are company-supplied, not the candidate's own work |
| Hiring assessments | HackerEarth, Codility, Qualified.io | Coding tests, project tasks, AI interview agents, AI-use proctoring | Same gap: employer-built tasks, no claim-to-evidence map |
| AI interviewer marketplace | [micro1](https://venturebeat.com/ai/how-micro1s-ai-interviewer-could-make-tech-hiring-more-efficient-and-fair), [Mercor](https://mercor.com/blog/1/) | AI video interviews on claimed skills and background; micro1 gives no pass/fail, humans decide | Conversation-based; no static analysis of code or uncertainty per skill |
| GitHub scoring | [GitRoll](https://aichief.com/ai-development-tools/gitroll-io/), Prog.ai | Scan GitHub, produce a score, rank and tech stack | Activity and quality scores only; no check that the person understands the code |
| Open-source student tools | [GitGauge](https://github.com/MrFByte/GitGauge), [GitSignal AI](https://github.com/nirvik34/github_analyzer) | LLM reads repos, outputs skills with evidence snippets or a 0–100 score | Same idea SkillProof's ClaimCheck could be mistaken for, so ClaimCheck alone is not novel |
| Credentials | [Credly / Open Badges 3.0](https://www.imsglobal.org/spec/ob/v3p0) | Signed, portable credentials with optional evidence, aligned to W3C VC 2.0 | Proves who issued a badge, not that the holder can perform now |
| India employability tests | Mercer \| Mettl Graduate Skill Index, Wheebox GET (India Skills Report) | Large-scale aptitude and employability tests | Generic tests; no link to the student's own projects |

Two market signals matter for SkillProof. Workera reports that only 11% of users estimate their own proficiency accurately before an adaptive assessment ([Business Insider via CB Insights](https://www.cbinsights.com/investor/workera)). And micro1 deliberately lets the AI give no pass or fail verdict, which matches SkillProof's human-review design.

## Research landscape by feature

Every SkillProof feature has prior research to build on. CodeViva has the strongest support; ClaimCheck and OwnershipLens have the most overlap with existing work.

| Feature | Closest research | What it shows | What it means for SkillProof |
| --- | --- | --- | --- |
| CodeViva | [Questions about Learners' Code](https://arxiv.org/pdf/2103.11138) (Lehtinen et al.) | Some students submit working programs yet cannot explain them | The foundational citation for asking students about their own code |
| CodeViva | [Code Interviews, SIGCSE 2025](https://arxiv.org/abs/2410.01010) (Kannam et al., UW) | TA-led interviews on take-home assignments pushed students to discuss their work | Human version of CodeViva; its workload is the problem SkillProof automates |
| CodeViva | [Testing Code Comprehension using GenAI](https://dl.acm.org/doi/10.1145/3754508.3754532) (ACM 2025); [UNSW automated oral assessment](https://www.unsw.edu.au/engineering/student-life/undergraduate-research-opportunities/advertised-taste-research-areas/automated-oral-assessments-at-scale-for-safeguarding-academic-integrity) | Personalised AI questions per submission; provisional grading on a transparent rubric | Close prior art: SkillProof must differ by tying questions to *claims* and *skills*, not to one assignment |
| CodeViva | [AI-Powered Viva Exams](https://library.iated.org/view/WANG2024AIP) (Coursera, ICERI 2024); [Conversational Exam](https://arxiv.org/abs/2601.10691) (Barba & Stegner, 2026) | AI vivas can scale integrity checks; live coding while explaining restores validity | Supports the "explain and modify" design |
| CodeViva (motivation) | [(Im)Paired Programming](https://arxiv.org/pdf/2607.26375) (Balepur et al., Jul 2026) | Agent users completed tasks but scored lower on comprehension of their own code (d = 0.9 on questions) | Strongest 2026 evidence that "repo exists" no longer implies "student understands it" |
| ClaimCheck / SkillGraph | [Towards Mining OSS Skills from GitHub Activity](https://arxiv.org/abs/2203.02027) (Liang, Zimmermann, Ford, ICSE 2022) | Tool DISKO detects skills from GitHub signals | Prior art for repo-to-skill mapping; cite and build beyond it |
| SkillGraph | [ESCO API](https://ec.europa.eu/esco/api/doc/esco-api-further-doc.html), [Lightcast Open Skills](https://docs.lightcast.io/lightcast-api/docs/general-taxonomies-skills) (33,000+ skills, 3-tier) | Public skill taxonomies with APIs | Use one as the node vocabulary instead of inventing skill names |
| OwnershipLens | [TRACE](https://arxiv.org/pdf/2510.03998) (2025); [Mitra & Kirsh, ASEE 2024](https://peer.asee.org/46576.pdf); [LLM Contribution Summarization](https://arxiv.org/pdf/2505.17710v1) (Insper, 2025) | git blame ownership, trivial-commit filtering, LLM summaries of each student's commits | Already done; keep OwnershipLens as an extension, not a novelty claim |
| CodeViva grading | [LLM-as-a-Grader](https://arxiv.org/abs/2511.10819) (Emory, 2025); [Human-in-the-loop LLM grading](https://arxiv.org/html/2603.13083) (VUB, 2026) | GPT-4o correlated up to 0.98 with TAs but matched exact scores in only 55% of quiz cases; hybrid grading cut time about 23% | Report exact agreement and kappa, not only correlation; keep humans on borderline cases |
| CodeViva grading (risk) | [LLMs-as-Judges survey](https://arxiv.org/pdf/2412.05579); [LLM-as-judge for code](https://arxiv.org/html/2604.16790) (2026) | Position, verbosity and self-preference biases; code judgments shift with prompt cues | Need fixed rubrics, quoted evidence and bias tests |
| EvidenceCard | [Bayesian Knowledge Tracing](https://link.springer.com/article/10.1007/s41237-018-0070-z) and IRT; [KT-USL](https://ceur-ws.org/Vol-4328/paper_5.pdf) (uncertainty-aware KT) | Probabilistic mastery estimates; KT-USL separates "low mastery" from "too little data" | Gives EvidenceCard a citable model for "insufficient evidence" vs "weak skill" |
| Integrity (do not build) | [Pan et al. 2024](https://arxiv.org/html/2401.03676v1); [Orenstrakh et al.](https://arxiv.org/pdf/2307.07411) | AI-code detectors perform poorly; GPTZero gave 52 false positives on 114 human submissions | Do not detect AI code; test understanding instead |

## Indian context

India now records academic credits nationally, but it has no national record of *demonstrated* skills from projects. That is the space SkillProof can fill.

- **APAAR ID and Academic Bank of Credits.** Over 26.35 crore verified APAAR IDs existed by 2 July 2026, linked to Aadhaar and DigiLocker. UGC told all higher education institutions to upload credit data to the ABC portal by 30 June 2026 ([PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jul/doc202675912501.pdf)).
- **National Credit Framework (NCrF).** NCrF covers academic, vocational and experiential learning; the 2026 PIB factsheet puts adoption at 196 universities ([PIB](https://www.pib.gov.in/FactsheetDetails.aspx?id=150693)). Experiential learning is exactly what project evidence could document.
- **Employability is the stated problem.** The India Skills Report 2026 puts BE/BTech employability at 70.15%, down from 71.5% ([Careers360](https://news.careers360.com/india-skills-report-2026-cs-computer-science-it-engineer-top-jobs-mba-employment-decline-ai-ml-bfsi-fmcg-pharma-women-hiring)). NIIT's 2026 gap report frames the shift as moving from credentials earned to capability proven ([Business Today](https://www.businesstoday.in/technology/story/india-doesnt-have-a-skills-shortage-it-has-a-readiness-crisis-in-the-age-of-ai-523219-2026-03-31)).
- **Data protection applies.** The DPDP Rules 2025 were notified on 13–14 November 2025, with obligations phased in up to 13 May 2027 ([PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)). SkillProof stores student code, viva answers and scores, so consent, purpose limitation and deletion must be designed in, not added later.

A realistic India angle for the project: SkillProof issues an Open Badges 3.0 credential per verified skill, with evidence links. That format is the kind of record institutions could later push to DigiLocker, without claiming any integration exists today.

## Gap analysis

Each existing approach covers one or two of SkillProof's capabilities; none covers the claim-to-comprehension chain end to end. Ratings are from the public descriptions cited above: Yes, Partial or No.

| Capability | Hiring tests (CodeSignal, HackerRank) | AI interviewers (micro1, Chakra) | GitHub scorers (GitRoll, student tools) | Research prototypes (QLC, UNSW, TRACE) | Credentials (Open Badges) | SkillProof (proposed) |
| --- | --- | --- | --- | --- | --- | --- |
| Uses the person's own existing code | No | Partial | Yes | Yes | No | Yes |
| Maps each claimed skill to specific evidence | No | No | Partial | No | Partial | Yes |
| Tests comprehension of that code | No | Partial | No | Yes | No | Yes |
| Asks the student to modify their code, checked by tests | No | No | No | Partial | No | Yes |
| Shows uncertainty and "insufficient evidence" | No | No | No | No | No | Yes |
| Human review of doubtful results | Partial | Yes | No | Yes | No | Yes |
| Individual share of team repos | No | No | Partial | Yes (TRACE) | No | Extension |
| Built for students and colleges | Partial | No | Partial | Yes | Partial | Yes |
| Portable, verifiable output | Partial | No | No | No | Yes | Proposed (Open Badges export) |

The defensible research gap: **claim-level, comprehension-tested, uncertainty-aware skill verdicts on a student's own projects, with faculty review**. Each piece exists somewhere; the chain does not.

## What SkillProof can do that is new

SkillProof's new contribution is a verification chain: claim, then evidence, then a comprehension check on that evidence, then a calibrated, reviewable verdict. State it as three claims in the synopsis and report.

> Figure: SkillProof verification chain · 5 steps, 3 outcomes (diagram in the source Claude Doc)

A weak or insufficient verdict loops back through a gap challenge, so the student can add new evidence instead of being marked down.

**Three novelty claims to defend**

1. **Claim-anchored comprehension testing.** Viva questions are generated from the exact code that supports a specific claim ("you claimed SQL; explain why this query in `orders.py` uses a LEFT JOIN"). Existing QLC and AI-viva work anchors questions to an assignment, not to a skill claim.
2. **An evidence-strength ladder with a three-state verdict.** Each skill gets *Supported*, *Weakly supported* or *Insufficient evidence*, never "false". Prior GitHub scorers output a single number.
3. **Calibrated, human-reviewed uncertainty.** Every verdict carries an interval, and the project reports how often faculty ratings fall inside it. No product reviewed publishes this.

**Evidence-strength ladder (proposed)**

| Level | Evidence | Example for "React" |
| --- | --- | --- |
| 0 | Claim only | "React" on the resume |
| 1 | Mentioned | React listed in `package.json` |
| 2 | Used | Components, hooks and props in the student's commits |
| 3 | Used non-trivially | Custom hooks, state management, tested components |
| 4 | Explained | Correct CodeViva answers about that code |
| 5 | Modified under test | Student makes a requested change and hidden tests pass |

**New ideas worth adding**

- **Explain-then-modify with mutation tasks.** The system makes a small, checkable change request (add a field, fix a planted bug) and runs tests in the Judge0/Docker sandbox. Changing code is harder to fake than explaining it.
- **AI-use disclosure instead of AI detection.** Students tag each repo with how they used AI. CodeViva then checks understanding either way, so honest disclosure costs nothing.
- **Comprehension Gap Index.** Claimed level minus demonstrated level, per skill. It gives faculty a class-level view of where claims outrun ability.
- **Per-student question generation.** Questions come from each student's own code, so shared answer banks do not help.
- **Student appeal.** A "request review" button on each verdict, logged to the audit trail. Workera added a similar human Score Appeal in 2025.
- **Evidence decay.** SkillDrift lowers the weight of old evidence, so a skill shown two years ago counts for less than one shown last month.
- **Open Badges 3.0 export.** Each *Supported* skill becomes a verifiable credential with links to the evidence and viva result.

## Risks and threats

The biggest risks are an LLM grading unfairly and a student being wrongly labelled. Each has a design answer.

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| LLM grader bias | Judges show position, verbosity and self-preference bias; code verdicts shift with prompt cues | Fixed rubric per question, quoted evidence required, answers scored blind to length, faculty review below a confidence threshold |
| Wrongful "cheating" labels | AI-code detectors are near chance in studies; false positives harm students | No AI detection at all; verdicts describe evidence, never intent |
| Live AI help during the viva | Tools such as Interview Coder and Cluely feed answers in real time | Short timed answers, follow-up questions on the student's previous answer, modify-under-test tasks, optional in-lab sessions |
| Viva anxiety | Oral exams raise anxiety for some students ([UniSQ, 2026](https://www.unisq.edu.au/news/2026/08/the-conversation-ai-cheating)) | Practice mode, text answers allowed, retakes, no single-viva verdict |
| Team repos | Shared code inflates or hides individual skill | OwnershipLens flags; viva limited to code the student authored |
| Taxonomy mismatch | Free-text claims ("MERN", "DSA") map badly to skills | Normalise claims to ESCO or Lightcast IDs; show the mapping to the student |
| Small sample | 10 repos cannot support agreement statistics | 20–30 students, several claims each (see Recommendations) |
| Privacy (DPDP) | Code, answers and scores are personal data | Explicit consent, read-only GitHub OAuth, data minimisation, deletion on request, no sharing with recruiters without opt-in |
| LLM cost and outages | Hosted API limits during demos | Cache questions, small open model fallback, recorded demo |

## Recommendations

Build a narrow MVP around CodeViva and ClaimCheck, and spend the saved time on evaluation. An honest evaluation is what makes a mini-project credible to a guide or a paper reviewer.

**Scope**

| Priority | Features | Why |
| --- | --- | --- |
| Must (MVP) | ClaimCheck, CodeViva (explain + one modify task), EvidenceCard with three-state verdict, faculty review queue | Carries all three novelty claims |
| Should | SkillGraph on an ESCO or Lightcast subset (about 40–60 CS skills), TaskBridge gap report | Makes gaps visible without building a full ontology |
| Could | OwnershipLens, SkillDrift, Open Badges export | Useful, but prior work exists or needs longer data |
| Won't (this semester) | AI-code detection, voice viva, mobile app | Unreliable or out of scope |

**Evaluation design**

| Objective | Data | Metric | Report |
| --- | --- | --- | --- |
| O1 ClaimCheck | 20–30 consenting students, 3–5 claims each (about 60–150 verdicts) | Cohen's kappa: system vs each faculty rater, and faculty vs faculty | Whether system–faculty agreement approaches faculty–faculty agreement |
| O2 CodeViva grading | 100+ viva answers double-marked by two faculty | Weighted kappa, exact agreement %, Spearman correlation | Exact agreement alongside correlation, since the Emory study shows they can differ widely |
| O3 EvidenceCard | Same students | Share of faculty ratings inside the stated interval; share of "insufficient evidence" verdicts | Whether stated uncertainty matches reality |
| O4 TaskBridge | 3 target roles | Number of generated challenges that pass sandbox tests; faculty usefulness rating (1–5) | Pass rate and examples |
| Usability | Students and faculty | System Usability Scale (SUS), short interviews | SUS score and themes |

The deck's O1 target of "at least 10 repositories" is too small for kappa to mean much; raise it to the student-and-claim count above.

**Demo plan (final review)**

1. A student enters claims (Java, React, SQL) and connects a repo.
2. ClaimCheck shows React as *Supported* with file links, SQL as *Insufficient evidence*.
3. CodeViva asks two React questions on the student's own component, then a modify task; tests run live.
4. EvidenceCard updates with an interval; one borderline answer lands in the faculty queue.
5. TaskBridge suggests an SQL challenge to close the gap.

## Sources

**Research papers**

1. Lehtinen et al., [Let's Ask Students About Their Programs, Automatically](https://arxiv.org/pdf/2103.11138) (Questions about Learners' Code).
2. Kannam, Yang, Dharm, Lin, [Code Interviews: Design and Evaluation of a More Authentic Assessment for Introductory Programming Assignments](https://arxiv.org/abs/2410.01010), SIGCSE 2025.
3. [Testing Code Comprehension using GenAI](https://dl.acm.org/doi/10.1145/3754508.3754532), ACM, 2025.
4. Wang et al., [AI-Powered Viva Exams: Advancing Academic Integrity in Online Education](https://library.iated.org/view/WANG2024AIP), ICERI 2024.
5. Barba and Stegner, [The Conversational Exam](https://arxiv.org/abs/2601.10691), 2026.
6. Balepur et al., [(Im)Paired Programming: Coding Agents Improve Productivity but Harm Understanding](https://arxiv.org/pdf/2607.26375), 2026.
7. Liang, Zimmermann, Ford, [Towards Mining OSS Skills from GitHub Activity](https://arxiv.org/abs/2203.02027), ICSE 2022.
8. [TRACE: AI-Assisted Assessment of Collaborative Projects in CS Education](https://arxiv.org/pdf/2510.03998), 2025.
9. Mitra and Kirsh, [Measuring Individual Contribution in Team-based Software Engineering Projects](https://peer.asee.org/46576.pdf), ASEE 2024.
10. Corsi Ferrão and de Miranda, [LLM Contribution Summarization in Software Projects](https://arxiv.org/pdf/2505.17710v1), 2025.
11. Byun, Rajwal, Choi, [LLM-as-a-Grader](https://arxiv.org/abs/2511.10819), 2025.
12. Vanhoyweghen et al., [Human-in-the-Loop LLM Grading for Handwritten Mathematics Assessments](https://arxiv.org/html/2603.13083), 2026.
13. [LLMs-as-Judges: A Comprehensive Survey](https://arxiv.org/pdf/2412.05579); [LLM-as-a-Judge for code](https://arxiv.org/html/2604.16790), 2026.
14. Zheng et al., [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/pdf/2306.05685), NeurIPS 2023.
15. Pan et al., [Assessing AI Detectors in Identifying AI-Generated Code](https://arxiv.org/html/2401.03676v1), 2024; Orenstrakh et al., [Detecting LLM-Generated Text in Computing Education](https://arxiv.org/pdf/2307.07411).
16. Deonovic et al., [Learning meets Assessment: IRT and BKT](https://arxiv.org/pdf/1803.05926); [KT-USL uncertainty-aware knowledge tracing](https://ceur-ws.org/Vol-4328/paper_5.pdf).

**Standards and taxonomies**

1. 1EdTech, [Open Badges 3.0 Specification](https://www.imsglobal.org/spec/ob/v3p0).
2. European Commission, [ESCO API](https://ec.europa.eu/esco/api/doc/esco-api-further-doc.html); Lightcast, [Open Skills taxonomy](https://docs.lightcast.io/lightcast-api/docs/general-taxonomies-skills).

**Products**

1. [LinkedIn Skill Assessments – no longer available](https://www.linkedin.com/help/learning/answer/a1690529); [LinkedIn Verified Skills, 2026](https://news.linkedin.com/2026/Verified_Skills).
2. [Workera Assessment Agent](https://www.workera.ai/platform/ai-agent/skills-assessments); [Workera Score Appeal](https://trainingindustry.com/press-release/measurement-and-analytics/challenge-your-score-workera-debuts-score-appeal-to-align-its-ai-agent-with-expert-human-judgment/).
3. [CodeSignal products](https://codesignal.com/products); [HackerRank, agentic-era hiring](https://www.hackerrank.com/blog/how-hackerrank-is-rebuilding-developer-hiring-for-the-agentic-era/); [TechCrunch on Chakra](https://techcrunch.com/2026/10/05/hackerranks-ai-interviewer-offers-a-glimpse-into-what-job-interviews-could-become/).
4. [micro1 AI interviewer (VentureBeat)](https://venturebeat.com/ai/how-micro1s-ai-interviewer-could-make-tech-hiring-more-efficient-and-fair); [Mercor](https://mercor.com/blog/1/).
5. [GitRoll review](https://aichief.com/ai-development-tools/gitroll-io/); [GitGauge](https://github.com/MrFByte/GitGauge); [GitSignal AI](https://github.com/nirvik34/github_analyzer).

**India and policy**

1. PIB, [ABC and APAAR backgrounder, July 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jul/doc202675912501.pdf); [PIB factsheet](https://www.pib.gov.in/FactsheetDetails.aspx?id=150693).
2. PIB, [DPDP Rules 2025 notified](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf).
3. Careers360, [India Skills Report 2026](https://news.careers360.com/india-skills-report-2026-cs-computer-science-it-engineer-top-jobs-mba-employment-decline-ai-ml-bfsi-fmcg-pharma-women-hiring); Business Today, [NIIT India Skills Gap Report 2026](https://www.businesstoday.in/technology/story/india-doesnt-have-a-skills-shortage-it-has-a-readiness-crisis-in-the-age-of-ai-523219-2026-03-31).
