"use client";
import { type ComponentProps, useLayoutEffect, useRef } from "react";

/**
 * A section that plays its entrance once, when it comes 15% into the screen (H2). The server renders it settled; on the
 * client it is marked `data-reveal="pending"` before the first paint and `"shown"` once seen, and the CSS in
 * globals.css (`.home-reveal`) does the rest. Reduced motion, or no IntersectionObserver: it stays settled.
 */
export function Reveal(props: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Already on screen at hydration: it was painted settled, so it stays so (no blink out and back in).
    if (el.getBoundingClientRect().top < window.innerHeight * 0.85) return;
    el.dataset.reveal = "pending";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        el.dataset.reveal = "shown";
        observer.disconnect();
      },
      // Any part of it 15% above the bottom edge: a section taller than the screen still plays.
      { threshold: 0, rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} {...props} />;
}
