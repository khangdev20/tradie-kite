"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

// Next can remount the page on Back without loading a new document.
let visitedHome = false;

// Read the actual row, including when a four-column gallery wraps to two or one.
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

/** Enhance the server-rendered page without delaying the content or any links. */
export function HomeMotion({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const returning = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const root = main.current;
    if (!root) return;
    // Strict Mode can run the effect twice for one visit, even across animation frames.
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    returning.current ??=
      visitedHome || navigation?.type === "back_forward" || !!history.state?.homeAction;
    visitedHome = true;
    const motion = window.matchMedia(
      "(prefers-reduced-motion: no-preference) and (forced-colors: none)",
    );
    const finishIntro = () => root.removeAttribute("data-intro");
    if (!motion.matches || !("IntersectionObserver" in window)) {
      finishIntro();
      return;
    }

    // CSS starts at first paint. Skip it when restoring navigation or focus.
    if (returning.current || location.hash || window.scrollY || document.activeElement !== document.body) {
      finishIntro();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        // A fast scroll can queue several positions of the same group in one delivery.
        const latest = new Map(entries.map((entry) => [entry.target, entry]));
        for (const [node, entry] of latest) {
          if (!(node instanceof HTMLElement) || node.dataset.reveal !== "ready") continue;
          if (!entry.isIntersecting && entry.boundingClientRect.bottom > 0) continue;
          observer.unobserve(node);
          // Don't fade out content already near the reader's eye after a jump.
          if (node.hasAttribute("data-rise") && entry.boundingClientRect.top > innerHeight * 0.55) {
            const delay = rowDelay(node);
            if (delay) node.style.setProperty("--rise-delay", `${delay}ms`);
            node.dataset.reveal = "entering";
          } else {
            node.dataset.reveal = "visible";
          }
        }
      },
      { rootMargin: "0px 0px -72px 0px" },
    );
    const targets = root.querySelectorAll<HTMLElement>("[data-reveal], [data-rise]");
    for (const node of targets) {
      if (node.dataset.reveal === "visible") continue;
      // A sliver of a card's top border can be visible before its text enters the viewport.
      if (
        node.hasAttribute("data-rise") &&
        (returning.current || node.getBoundingClientRect().top < innerHeight - 4)
      ) {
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

    function followAnchor() {
      finishIntro();
      showSection(document.querySelector(":target"));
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
    if (location.hash) followAnchor();
    window.addEventListener("hashchange", followAnchor, { signal });
    root.addEventListener("focusin", (event) => showSection(event.target), { signal });
    root.addEventListener("pointerdown", (event) => {
      if (event.target instanceof Element && event.target.closest("a, button, summary")) {
        showSection(event.target);
      }
    }, { signal });
    root.addEventListener("animationend", (event) => {
      if (event.animationName !== "home-rise" || !(event.target instanceof Element)) return;
      const group = event.target.closest<HTMLElement>("[data-rise]");
      if (group) group.dataset.reveal = "visible";
    }, { signal });
    window.addEventListener("pagehide", finishIntro, once);
    motion.addEventListener("change", finishAll, once);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, []);

  return (
    <main id="main" tabIndex={-1} ref={main} data-intro="">
      {children}
    </main>
  );
}
