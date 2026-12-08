import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router";
import { calmTransition } from "./design/motion";
import LandingPage from "./pages/landing/LandingPage";

// The landing page is in the main bundle (first paint); everything else loads on demand.
const DesignGuidePage = lazy(() => import("./pages/DesignGuidePage"));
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
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={calmTransition}
        onAnimationStart={() => window.scrollTo({ top: 0 })}
      >
        <Suspense fallback={<div className="min-h-dvh" />}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/design" element={<DesignGuidePage />} />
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
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}
