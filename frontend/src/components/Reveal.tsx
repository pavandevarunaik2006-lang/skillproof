import { motion } from "motion/react";
import type { ReactNode } from "react";
import { duration, ease } from "../design/motion";

/**
 * Fades and lifts content in once when it scrolls into view. With reduced motion the
 * global <MotionConfig reducedMotion="user"> drops the movement and keeps a plain fade.
 */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-12% 0px" }}
      transition={{ duration: duration.slow * 1.4, ease: ease.out, delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Splits a heading into words that rise in one after another. Pure CSS (sp-rise in
 * index.css), so it starts at first paint without waiting for JavaScript: the hero
 * headline is the page's largest paint. Screen readers get the plain text.
 */
export function StaggerText({ text, className, startIndex = 0 }: { text: string; className?: string; startIndex?: number }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <span key={i} className="sp-rise inline-block" style={{ animationDelay: `${(startIndex + i) * 60}ms` }}>
            {word}
            {i < words.length - 1 && " "}
          </span>
        ))}
      </span>
    </span>
  );
}
