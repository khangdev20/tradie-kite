// Customer onboarding guide route — prototype UI only (no API wiring).
import { notFound } from "next/navigation";
import { prototypeMetadata } from "@/lib/prototype-metadata";
import { GuideScreen } from "./GuideScreen";

export const metadata = prototypeMetadata({
  title: "Getting started | TradieKite",
  description: "A quick tour: see quotes, pay in a tap, and book again.",
});

export default function GuidePage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-tm-canvas px-5 py-9 text-tm-ink sm:px-8">
      <GuideScreen />
    </main>
  );
}
