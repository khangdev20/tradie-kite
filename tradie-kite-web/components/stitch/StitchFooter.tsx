import { directoryHref, tradeLabels } from "@/lib/public-tradies";
import Link from "next/link";
import { StitchLogo } from "./StitchLogo";

const footerLink =
  "inline-flex min-h-11 min-w-11 items-center rounded-sm py-1.5 hover:text-warm-ivory hover:underline focus-visible:outline-kite-gold";

const groups = {
  Product: [
    ["Features", "/#benefits"],
    ["Jobs and scheduling", "/#walkthrough"],
    ["Payments", "/#payments"],
    ["Business Panel", "/#business-panel"],
    ["Pricing", "/#pricing"],
  ],
  Customers: [
    ["Find a Tradie", "/find"],
    ["Smart Match", "/match"],
    ["Sample profile", "/p/daves-plumbing-co?preview=sample"],
    ["Request a booking", "/book"],
    ["Tracking demo", "/track/demo-tk-4821"],
  ],
  "For Tradies": [
    ["Run your trade", "/for-tradies"],
    ["Start free", "/join"],
    ["Sign in", "/sign-in"],
    ["Founding offer", "/offer"],
  ],
  Industries: (["PLUMBER", "ELECTRICIAN", "CARPENTER", "HVAC"] as const).map((code) => [
    tradeLabels[code],
    directoryHref(code),
  ]),
  Resources: [
    ["FAQs", "/#faq"],
    ["Terms & Conditions", "/legal/terms"],
    ["Privacy Policy", "/legal/privacy"],
    ["Community Standards", "/legal/community"],
    ...(process.env.NODE_ENV === "development" ? [["Design tokens", "/design"]] : []),
  ],
};

export function StitchFooter() {
  return (
    <footer className="border-t border-warm-ivory/10 bg-deep-forest text-warm-ivory">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-6">
        <div className="grid grid-cols-2 gap-10 border-b border-warm-ivory/15 pb-12 md:grid-cols-3 lg:grid-cols-6">
          <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
            <StitchLogo variant="dark" size="sm" />
            <p className="text-[14px] text-warm-ivory/75">Less admin. More life.</p>
          </div>

          {Object.entries(groups).map(([title, links]) => (
            <div key={title}>
              <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">
                {title}
              </p>
              <ul className="flex flex-col text-[14px] text-warm-ivory/80">
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className={footerLink}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center justify-between gap-4 pt-8 text-[14px] text-warm-ivory/75 sm:flex-row">
          <p>© TradieKite · tradiekite.com.au</p>
          <p>Australia (English · AUD $ · 0% customer payment cut)</p>
        </div>
      </div>
    </footer>
  );
}
