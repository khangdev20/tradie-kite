import { Suspense } from "react";
import type { Metadata } from "next";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { FindClient } from "./FindClient";

export const metadata: Metadata = {
  title: "Find a Tradie — Interactive Map | TradieKite",
  description:
    "Find Australian tradies by trade and suburb and view their public profiles.",
};

export default function FindPage() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-warm-ivory text-ink">
      <StitchHeader />
      <main id="main" className="relative mt-4 flex-1 overflow-hidden sm:mt-6">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-soft-sage p-6">
              <div className="rounded-2xl border border-border bg-warm-ivory px-6 py-5 shadow-elevated">
                <h1 className="font-headline text-[22px] font-extrabold text-forest-green">
                  Loading tradies map…
                </h1>
              </div>
            </div>
          }
        >
          <FindClient />
        </Suspense>
      </main>
    </div>
  );
}
