import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../design/useReducedMotion";
import { HeroPoster } from "./HeroPoster";
import { hasWebGL } from "./webgl";

// three.js and the scene load in their own chunk, only after the page has painted.
const HeroScene = lazy(() => import("./HeroScene"));

/**
 * Background for the landing hero.
 * - First paint: the SVG poster (no JavaScript-heavy work).
 * - After the browser is idle: the 3D scene fades in over the poster.
 * - No WebGL: the poster stays. Reduced motion: one still 3D frame.
 * - Off-screen or hidden tab: rendering stops.
 */
export function HeroBackdrop() {
  const container = useRef<HTMLDivElement>(null);
  const still = usePrefersReducedMotion();
  const [load, setLoad] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    if (!hasWebGL()) return;
    const start = () => setLoad(true);

    // Phones and tablets: setting up the scene costs about a second of CPU, so wait for the
    // visitor's first touch, scroll or key press instead of blocking the page while it loads.
    if (window.matchMedia("(max-width: 767px), (pointer: coarse)").matches) {
      const events = ["pointerdown", "touchstart", "scroll", "keydown", "wheel"] as const;
      const onFirstInteraction = () => {
        events.forEach((e) => window.removeEventListener(e, onFirstInteraction));
        start();
      };
      events.forEach((e) => window.addEventListener(e, onFirstInteraction, { passive: true, once: true }));
      return () => events.forEach((e) => window.removeEventListener(e, onFirstInteraction));
    }

    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 600);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { rootMargin: "100px" });
    observer.observe(el);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div ref={container} className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0">
        <HeroPoster />
      </div>
      {load && (
        <Suspense fallback={null}>
          <div className="absolute inset-0 animate-[sp-fade-in_1.2s_var(--sp-ease-out)_both]">
            <HeroScene active={onScreen && tabVisible} still={still} />
          </div>
        </Suspense>
      )}
      {/* Soft scrim behind the headline and paragraph, so text keeps its contrast over the scene. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_42%_34%_at_50%_52%,color-mix(in_srgb,var(--sp-bg)_78%,transparent)_0%,color-mix(in_srgb,var(--sp-bg)_40%,transparent)_60%,transparent_100%)]" />
      {/* Fades the scene into the page at the edges. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,var(--sp-bg)_100%)]" />
    </div>
  );
}
