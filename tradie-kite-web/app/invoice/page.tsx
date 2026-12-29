import type { Metadata } from "next";
import Image from "next/image";
import { CustomerInvoice } from "./CustomerInvoice";

export const metadata: Metadata = {
  title: "Your invoice | TradieKite",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvoicePage() {
  return (
    <main id="main" className="mx-auto max-w-lg px-4 pt-8 pb-16 text-tm-ink sm:pt-14">
      <Image className="mx-auto mb-7" priority alt="TradieKite" src="/brand/tradiekite-horizontal-on-light.svg" width={144} height={34} />
      <CustomerInvoice />
    </main>
  );
}
