"use client";

import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from "react";
import type { PublicTradie } from "./public-tradies";
import { usePathname } from "next/navigation";

type Draft = {
  slug: string;
  profileId: string;
  description: string;
  preferredTime: string;
  suburb: string;
};

export type Preferences = {
  trade: PublicTradie["tradeType"];
  jobSummary: string;
  hasParts: boolean;
  emergency: boolean;
  suburb: string;
  urgency: "today" | "tomorrow" | "week" | "flexible";
  priority: "closest" | "availability" | "rating" | "callout";
  specialty: string;
  origin: { lat: number; lng: number } | null;
  windowChoice: "any" | "morning" | "afternoon";
};

type Position = { slug: string; target: string; top: number };
export type MatchReturn = Position & {
  source: "match";
  profileId: string;
  preferences: Preferences;
  selected: { id: string; slug: string }[];
  compare: boolean;
};
type FindReturn = Position & {
  source: "find";
  query: string;
  pages: number;
  filtersOpen: boolean;
  origin: GeolocationCoordinates | null;
  sheet: "min" | "half" | "full";
  drawerOpen: boolean;
  spotlightOpen: boolean;
};
type Results = MatchReturn | FindReturn;

const MatchDraft = createContext<{
  draft: Draft | null;
  results: Results | null;
  choose: (draft: Draft | null, results?: Results) => void;
} | null>(null);

export const useMatchDraft = () => {
  const context = useContext(MatchDraft);
  if (!context) throw new Error("Missing MatchDraftProvider");
  return context;
};

// Keep one return journey per tab. Contact details and consent never leave the form.
export function MatchDraftProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const choose = useCallback((recipient: Draft | null, from?: Results) => {
    setDraft(recipient);
    setResults(from ?? null);
  }, []);
  const recipient = results ?? draft;
  if (
    recipient &&
    path !== `/${results?.source ?? "match"}` &&
    path !== "/book" &&
    path !== `/p/${recipient.slug}`
  ) {
    choose(null);
  }
  return <MatchDraft.Provider value={{ draft, results, choose }}>{children}</MatchDraft.Provider>;
}

// Consume on mount only. Saving a new destination on this page must not restore it.
export function usePreviousResults(source: Results["source"]) {
  const { results, choose } = useMatchDraft();
  const [previous] = useState(() => (results?.source === source ? results : null));
  useEffect(() => {
    if (previous) choose(null);
  }, [previous, choose]);
  return previous;
}

function visibleResult(key: string) {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-result]")).find(
    (el) => el.dataset.result === key && el.getClientRects().length,
  );
}

export function resultPosition(slug: string, target: string): Position {
  return { slug, target, top: visibleResult(target)?.getBoundingClientRect().top ?? 100 };
}

export function useRestoreResult(previous: Position | null, ready: boolean, missing: boolean) {
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || !previous || restored.current) return;
    const frame = requestAnimationFrame(() => {
      restored.current = true;
      const link = !missing && (visibleResult(previous.target) ?? visibleResult(previous.slug));
      if (!link) {
        visibleResult(":heading")?.focus();
        return;
      }
      const scroller = link.closest("[data-results-scroll]") ?? document.scrollingElement;
      if (scroller)
        scroller.scrollBy({ top: link.getBoundingClientRect().top - previous.top, behavior: "instant" });
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [previous, ready, missing]);
}
