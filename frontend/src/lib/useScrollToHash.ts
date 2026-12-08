import { useEffect } from "react";
import { useLocation } from "react-router";

/**
 * Scrolls to the element named in the URL hash once the page's data has loaded, so links from
 * the EvidenceCard to a source record (FR-EC-2) land on it. Instant: no smooth-scroll motion.
 */
export function useScrollToHash(ready: boolean) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!ready || !hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    target?.scrollIntoView({ block: "start" });
  }, [ready, hash]);
}
