import Image from "next/image";
import { ComplianceProfile } from "./ComplianceProfile";

export const metadata = {
  title: "Compliance profile | TradieKite",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default function CompliancePage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-6 text-ink sm:py-12">
      <Image src="/brand/tradiekite-horizontal-on-light.svg" alt="TradieKite" width={135} height={36} />
      <h1 className="mt-7 mb-4 font-headline text-3xl font-extrabold tracking-tight">Compliance profile</h1>
      <ComplianceProfile />
    </main>
  );
}
