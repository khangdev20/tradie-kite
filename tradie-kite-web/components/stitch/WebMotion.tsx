"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const visitedPages = new Set<string>();

function rowDelay(node: HTMLElement) {
  if (!node.parentElement?.hasAttribute("data-stagger")) return 0;
  let previous = node.previousElementSibling;
  let delay = 0;
  while (previous instanceof HTMLElement && previous.offsetTop === node.offsetTop && delay < 270) {
    delay += 90;
    previous = previous.previousElementSibling;
  }
  return delay;
}

/**
 * Progressive-enhancement motion container mirroring ADR-0137 / ADR-0138 safety rules:
 * - Always renders final visible HTML when JS is off, reduced-motion is on, or forced-colors is active.
 * - Cancels reveals immediately on keyboard focus, pointer tap, Back navigation, or anchor jumps.
 */
export function WebMotion({
  pageKey,
  className = "",
  children,
}: {
  pageKey: string;
  className?: string;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const returning = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    returning.current ??=
      visitedPages.has(pageKey) || navigation?.type === "back_forward";
    visitedPages.add(pageKey);

    const motion = window.matchMedia(
      "(prefers-reduced-motion: no-preference) and (forced-colors: none)",
    );
    const finishIntro = () => root.removeAttribute("data-intro");

    if (!motion.matches || !("IntersectionObserver" in window)) {
      finishIntro();
      return;
    }

    if (
      returning.current ||
      location.hash ||
      window.scrollY > 24 ||
      document.activeElement !== document.body
    ) {
      finishIntro();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const latest = new Map(entries.map((entry) => [entry.target, entry]));
        for (const [node, entry] of latest) {
          if (!(node instanceof HTMLElement) || node.dataset.reveal !== "ready") continue;
          if (!entry.isIntersecting && entry.boundingClientRect.bottom > 0) continue;
          observer.unobserve(node);
          if (node.hasAttribute("data-rise") && entry.boundingClientRect.top > innerHeight * 0.55) {
            const delay = rowDelay(node);
            if (delay) node.style.setProperty("--rise-delay", `${delay}ms`);
            node.dataset.reveal = "entering";
          } else {
            node.dataset.reveal = "visible";
          }
        }
      },
      { rootMargin: "0px 0px -64px 0px" },
    );

    const targets = root.querySelectorAll<HTMLElement>("[data-rise]");
    for (const node of targets) {
      if (node.dataset.reveal === "visible") continue;
      if (returning.current || node.getBoundingClientRect().top < innerHeight - 8) {
        node.dataset.reveal = "visible";
        continue;
      }
      node.dataset.reveal = "ready";
      observer.observe(node);
    }

    function showSection(target: EventTarget | null) {
      const section = target instanceof Element ? target.closest("section") : null;
      if (!section || !root?.contains(section)) return;
      for (const node of section.querySelectorAll<HTMLElement>("[data-rise]")) {
        observer.unobserve(node);
        node.dataset.reveal = "visible";
      }
    }

    function finishAll() {
      finishIntro();
      observer.disconnect();
      for (const node of targets) node.dataset.reveal = "visible";
    }

    const controller = new AbortController();
    const { signal } = controller;
    const once = { once: true, signal };

    document.addEventListener("focusin", finishIntro, once);
    root.addEventListener("focusin", (event) => showSection(event.target), { signal });
    root.addEventListener(
      "pointerdown",
      (event) => {
        if (event.target instanceof Element && event.target.closest("a, button, summary")) {
          showSection(event.target);
        }
      },
      { signal },
    );
    root.addEventListener(
      "animationend",
      (event) => {
        if (event.animationName !== "tk-rise" || !(event.target instanceof Element)) return;
        const group = event.target.closest<HTMLElement>("[data-rise]");
        if (group) group.dataset.reveal = "visible";
      },
      { signal },
    );
    window.addEventListener("pagehide", finishIntro, once);
    motion.addEventListener("change", finishAll, once);

    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [pageKey]);

  return (
    <div ref={rootRef} data-intro="" className={`tk-motion ${className}`}>
      {children}
    </div>
  );
}
