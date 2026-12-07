import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { duration, ease } from "./motion";

const css = readFileSync(resolve(__dirname, "tokens.css"), "utf8");

/** Reads the --sp-* custom properties declared in the block that starts with `selector`. */
function themeVars(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--sp-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function luminance(hex: string): number {
  const channels = hex.replace("#", "").match(/../g)!.map((c) => parseInt(c, 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each([
  ["dark", ':root,\n[data-theme="dark"]'],
  ["light", '[data-theme="light"]'],
])("%s theme meets WCAG AA (4.5:1) for text", (_name, selector) => {
  const t = themeVars(selector);
  const surfaces = ["bg", "bg-raised", "surface", "surface-2"];
  const texts = ["text", "text-muted", "text-faint", "accent-text", "supported", "weak", "insufficient", "danger"];

  it.each(surfaces.flatMap((s) => texts.map((x) => [x, s])))("%s on %s", (text, surface) => {
    expect(contrast(t[text], t[surface])).toBeGreaterThanOrEqual(4.5);
  });

  it("button text on both ends of the accent gradient", () => {
    expect(contrast(t["on-accent"], t["cyan"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["on-accent"], t["violet"])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("motion tokens", () => {
  it("motion.ts mirrors the CSS durations and easings", () => {
    const root = themeVars(":root {");
    expect(root["dur-fast"]).toBe(`${duration.fast * 1000}ms`);
    expect(root["dur-base"]).toBe(`${duration.base * 1000}ms`);
    expect(root["dur-slow"]).toBe(`${duration.slow * 1000}ms`);
    expect(root["ease-out"]).toBe(`cubic-bezier(${ease.out.join(", ")})`);
    expect(root["ease-in-out"]).toBe(`cubic-bezier(${ease.inOut.join(", ")})`);
  });
});
