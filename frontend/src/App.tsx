import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import LandingPage from "./pages/landing/LandingPage";

// The landing page is in the main bundle (first paint); everything else loads on demand.
const DesignGuidePage = lazy(() => import("./pages/DesignGuidePage"));
const DemoPage = lazy(() => import("./pages/DemoPage"));
const AdminPage = lazy(() => import("./pages/app/AdminPage"));
const ImprovePage = lazy(() => import("./pages/app/ImprovePage"));
const ResumePage = lazy(() => import("./pages/app/ResumePage"));
const SignInPage = lazy(() => import("./pages/auth/SignInPage"));
const SignUpPage = lazy(() => import("./pages/auth/SignUpPage"));
const ConsentPage = lazy(() => import("./pages/auth/ConsentPage"));
const AppHomePage = lazy(() => import("./pages/app/AppHomePage"));
const EvidencePage = lazy(() => import("./pages/app/EvidencePage"));
const GitHubCallbackPage = lazy(() => import("./pages/app/GitHubCallbackPage"));
const ClaimsPage = lazy(() => import("./pages/app/ClaimsPage"));
const ClaimDetailPage = lazy(() => import("./pages/app/ClaimDetailPage"));
const VivaPage = lazy(() => import("./pages/app/VivaPage"));
const ReviewQueuePage = lazy(() => import("./pages/app/ReviewQueuePage"));
const ReviewDetailPage = lazy(() => import("./pages/app/ReviewDetailPage"));
const MarkingPage = lazy(() => import("./pages/app/MarkingPage"));
const YourDataPage = lazy(() => import("./pages/app/YourDataPage"));
const SkillGraphPage = lazy(() => import("./pages/app/SkillGraphPage"));
const TaskBridgePage = lazy(() => import("./pages/app/TaskBridgePage"));
const SkillChallengesPage = lazy(() => import("./pages/app/ChallengesPage").then((m) => ({ default: m.SkillChallengesPage })));
const ChallengePage = lazy(() => import("./pages/app/ChallengesPage").then((m) => ({ default: m.ChallengePage })));
const BadgesPage = lazy(() => import("./pages/app/BadgesPage"));
const PublicBadgePage = lazy(() => import("./pages/PublicBadgePage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

export default function App() {
  const { pathname, hash } = useLocation();
  // New page, new scroll position; in-page anchors (#answer-2) keep theirs. No page transitions.
  useEffect(() => {
    if (!hash) window.scrollTo({ top: 0 });
  }, [pathname, hash]);
  return (
        <Suspense fallback={<div className="min-h-dvh" />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/design" element={<DesignGuidePage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            <Route path="/consent" element={<ConsentPage />} />
            <Route path="/app" element={<AppHomePage />} />
            <Route path="/app/evidence" element={<EvidencePage />} />
            <Route path="/app/github/callback" element={<GitHubCallbackPage />} />
            <Route path="/app/claims" element={<ClaimsPage />} />
            <Route path="/app/claims/:id" element={<ClaimDetailPage />} />
            <Route path="/app/viva/:id" element={<VivaPage />} />
            <Route path="/app/review" element={<ReviewQueuePage />} />
            <Route path="/app/review/:id" element={<ReviewDetailPage />} />
            <Route path="/app/marking" element={<MarkingPage />} />
            <Route path="/app/data" element={<YourDataPage />} />
            <Route path="/app/admin" element={<AdminPage />} />
            <Route path="/app/improve" element={<ImprovePage />} />
            <Route path="/app/resume" element={<ResumePage />} />
            <Route path="/app/skills" element={<SkillGraphPage />} />
            <Route path="/app/taskbridge" element={<TaskBridgePage />} />
            <Route path="/app/taskbridge/skills/:code" element={<SkillChallengesPage />} />
            <Route path="/app/taskbridge/challenges/:id" element={<ChallengePage />} />
            <Route path="/app/badges" element={<BadgesPage />} />
            <Route path="/badge/:slug" element={<PublicBadgePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
  );
}
