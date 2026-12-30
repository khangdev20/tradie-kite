import { Suspense } from "react";
import type { Metadata } from "next";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";
import { BookScreen } from "./BookScreen";

export const metadata: Metadata = {
  title: "Request a Job | TradieKite",
  description:
    "Send job details and a preferred time to your chosen tradie.",
};

export default function BookPage() {
  return (
    <div className="min-h-screen bg-warm-ivory pt-2 text-ink sm:pt-4">
      <StitchHeader />
      <main id="main">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1040px] px-6 py-12">
              <h1 className="font-headline text-[32px] font-extrabold text-forest-green">
                Request a job
              </h1>
              <div className="tm-skeleton mt-6 h-96 w-full" />
            </div>
          }
        >
          <BookScreen />
        </Suspense>
      </main>
      <StitchFooter />
    </div>
  );
}
