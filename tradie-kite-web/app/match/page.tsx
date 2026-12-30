import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";
import { MatchClient } from "./MatchClient";

export const metadata: Metadata = {
  title: "Find me a Tradie — Smart Matching | TradieKite",
  description: "Tell us what needs fixing and compare up to 3 local Australian tradies side by side.",
};

export default function MatchPage() {
  if (process.env.NEXT_PUBLIC_SMART_MATCH_ENABLED === "false") redirect("/find");
  return (
    <div className="min-h-screen bg-warm-ivory pt-2 text-ink sm:pt-4">
      <StitchHeader />
      <main id="main">
        <MatchClient />
      </main>
      <StitchFooter />
    </div>
  );
}
