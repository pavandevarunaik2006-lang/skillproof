import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from "motion/react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { duration, ease } from "../../design/motion";

/**
 * Motion for the public landing page only (D59). App, viva and review screens stay still.
 * Every effect here respects prefers-reduced-motion: MotionConfig drops transforms, and the
 * count-up and typing effects show their final state at once.
 */

/** Fades and lifts its children once, when they first scroll into view. */
export function Reveal({ children, delay = 0, y = 18, className, ...rest }: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
} & Omit<HTMLMotionProps<"div">, "children">) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: duration.slow, ease: ease.out, delay }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** A headline whose words rise out of a clipping line, one after another. */
export function RisingWords({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <span key={`${word}-${i}`} className="inline-block overflow-hidden pb-[0.12em] align-bottom">
            <motion.span
              className="inline-block"
              initial={{ y: "110%" }}
              animate={{ y: "0%" }}
              transition={{ duration: 0.7, ease: ease.out, delay: delay + i * 0.06 }}
            >
              {word}
              {i < words.length - 1 ? " " : ""}
            </motion.span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** Counts up to a number when it scrolls into view. */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, { duration: 1.4, ease: ease.out, onUpdate: setShown });
    return () => controls.stop();
  }, [inView, reduce, value]);

  return (
    <span ref={ref}>
      <span className="sr-only">{value.toFixed(decimals)}</span>
      <span aria-hidden="true">{shown.toFixed(decimals)}</span>
    </span>
  );
}

/** Tilts its child a few degrees toward the pointer, with a soft light that follows it. */
export function PointerTilt({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(y, [0, 1], [4, -4]), { stiffness: 140, damping: 18 });
  const rotateY = useSpring(useTransform(x, [0, 1], [-5, 5]), { stiffness: 140, damping: 18 });
  const glow = useTransform([x, y], ([gx, gy]: number[]) =>
    `radial-gradient(28rem circle at ${gx * 100}% ${gy * 100}%, color-mix(in srgb, var(--sp-accent) 9%, transparent), transparent 60%)`);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - box.left) / box.width);
    y.set((e.clientY - box.top) / box.height);
  };
  const leave = () => {
    x.set(0.5);
    y.set(0.5);
  };

  return (
    <div className={className} style={{ perspective: 1200 }} onPointerMove={move} onPointerLeave={leave}>
      <motion.div className="relative" style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}>
        {children}
        {!reduce && (
          <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-md" style={{ background: glow }} />
        )}
      </motion.div>
    </div>
  );
}

/** Quiet hero backdrop: a fading dot grid and two slowly drifting tints of the accent. */
export function HeroBackdrop() {
  const reduce = useReducedMotion();
  const drift = (dx: number, dy: number, seconds: number) =>
    reduce ? {} : {
      animate: { x: [0, dx, 0], y: [0, dy, 0] },
      transition: { duration: seconds, repeat: Infinity, ease: "easeInOut" as const },
    };
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage: "radial-gradient(var(--sp-line-strong) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "radial-gradient(ellipse 70% 60% at 65% 40%, black 10%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 65% 40%, black 10%, transparent 75%)",
        }}
      />
      <motion.div
        className="absolute -top-40 right-[-10%] size-[38rem] rounded-full blur-3xl"
        style={{ background: "color-mix(in srgb, var(--sp-accent) 16%, transparent)" }}
        {...drift(-60, 40, 18)}
      />
      <motion.div
        className="absolute bottom-[-30%] left-[-10%] size-[30rem] rounded-full blur-3xl"
        style={{ background: "color-mix(in srgb, var(--sp-highlight) 28%, transparent)" }}
        {...drift(50, -30, 22)}
      />
    </div>
  );
}

/** Reveals a horizontal element from left to right, after a delay. */
export function Wipe({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ clipPath: "inset(0 100% 0 0)" }}
      animate={{ clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration: 1.1, ease: ease.inOut, delay }}
    >
      {children}
    </motion.div>
  );
}
