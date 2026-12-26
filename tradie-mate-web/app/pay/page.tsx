// Customer pay-invoice route — prototype UI only (no API wiring).
import { notFound } from "next/navigation";
import { prototypeMetadata } from "@/lib/prototype-metadata";
import { PayScreen } from "./PayScreen";

export const metadata = prototypeMetadata({
  title: "Pay invoice | TradieKite",
  description: "Pay your invoice by card, Apple Pay or PayID. Money goes straight to your tradie.",
});

export default function PayPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-tm-canvas text-tm-ink">
      <PayScreen />
    </main>
  );
}
