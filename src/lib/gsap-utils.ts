"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Lightweight, non-blocking GSAP entrance animation for page headers, KPI cards, and sections.
 * Respects prefers-reduced-motion and cleans up on unmount.
 */
export function usePageReveal(deps: unknown[] = []) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const headers = el.querySelectorAll("[data-gsap='page-header']");
      if (headers.length > 0) {
        gsap.fromTo(
          headers,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.28, ease: "power2.out", clearProps: "transform" }
        );
      }

      const cards = el.querySelectorAll("[data-gsap='kpi-card']");
      if (cards.length > 0) {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.3,
            stagger: 0.04,
            ease: "power2.out",
            clearProps: "transform",
          }
        );
      }

      const sections = el.querySelectorAll("[data-gsap='fade-up']");
      if (sections.length > 0) {
        gsap.fromTo(
          sections,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.32,
            stagger: 0.06,
            delay: 0.05,
            ease: "power2.out",
            clearProps: "transform",
          }
        );
      }
    }, el);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return containerRef;
}

export function animatePanelIn(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { opacity: 0, y: 8, scale: 0.985 },
    { opacity: 1, y: 0, scale: 1, duration: 0.2, ease: "power2.out", clearProps: "transform" }
  );
}
