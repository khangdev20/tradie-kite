"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

type Draft = {
  slug: string;
  profileId: string;
  description: string;
  preferredTime: string;
  suburb: string;
};

const MatchDraft = createContext<{
  draft: Draft | null;
  choose: (draft: Draft | null) => void;
} | null>(null);

export const useMatchDraft = () => {
  const context = useContext(MatchDraft);
  if (!context) throw new Error("Missing MatchDraftProvider");
  return context;
};

// Keep job details in this tab's React tree only. Contact details stay in the request form.
export function MatchDraftProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [draft, choose] = useState<Draft | null>(null);
  if (draft && path !== "/match" && path !== "/book" && path !== `/p/${draft.slug}`) {
    choose(null);
  }
  return <MatchDraft.Provider value={{ draft, choose }}>{children}</MatchDraft.Provider>;
}
