import Link from "next/link";
import { StitchLogo } from "./StitchLogo";

export function StitchFooter() {
  return (
    <footer className="border-t border-warm-ivory/10 bg-deep-forest text-warm-ivory">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-6">
        <div className="grid grid-cols-2 gap-10 border-b border-warm-ivory/15 pb-12 md:grid-cols-6">
          <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
            <StitchLogo variant="dark" size="sm" />
            <p className="text-[14px] text-warm-ivory/75">Less admin. More life.</p>
          </div>

          <div>
            <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">Product</p>
            <ul className="flex flex-col gap-2.5 text-[14px] text-warm-ivory/80">
              <li><Link href="/#benefits" className="hover:text-warm-ivory">Features</Link></li>
              <li><Link href="/#walkthrough" className="hover:text-warm-ivory">Jobs and scheduling</Link></li>
              <li><Link href="/#payments" className="hover:text-warm-ivory">Payments</Link></li>
              <li><Link href="/#business-panel" className="hover:text-warm-ivory">Business Panel</Link></li>
              <li><Link href="/#pricing" className="hover:text-warm-ivory">Pricing</Link></li>
            </ul>
          </div>

          <div>
            <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">Customers</p>
            <ul className="flex flex-col gap-2.5 text-[14px] text-warm-ivory/80">
              <li><Link href="/find" className="hover:text-warm-ivory">Find a Tradie</Link></li>
              <li><Link href="/match" className="hover:text-warm-ivory">Smart Match</Link></li>
              <li><Link href="/p/daves-plumbing-co?preview=sample" className="hover:text-warm-ivory">Sample profile</Link></li>
              <li><Link href="/book" className="hover:text-warm-ivory">Request a booking</Link></li>
              <li><Link href="/track/demo-tk-4821" className="hover:text-warm-ivory">Tracking demo</Link></li>
            </ul>
          </div>

          <div>
            <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">For Tradies</p>
            <ul className="flex flex-col gap-2.5 text-[14px] text-warm-ivory/80">
              <li><Link href="/for-tradies" className="hover:text-warm-ivory">Run your trade</Link></li>
              <li><Link href="/join" className="hover:text-warm-ivory">Start free</Link></li>
              <li><Link href="/sign-in" className="hover:text-warm-ivory">Sign in</Link></li>
              <li><Link href="/offer" className="hover:text-warm-ivory">Founding offer</Link></li>
            </ul>
          </div>

          <div>
            <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">Industries</p>
            <ul className="flex flex-col gap-2.5 text-[14px] text-warm-ivory/80">
              <li><Link href="/find?trade=Plumbing" className="hover:text-warm-ivory">Plumbers</Link></li>
              <li><Link href="/find?trade=Electrical" className="hover:text-warm-ivory">Electricians</Link></li>
              <li><Link href="/find?trade=Carpentry" className="hover:text-warm-ivory">Carpenters</Link></li>
              <li><Link href="/find?trade=Landscaping" className="hover:text-warm-ivory">Landscapers</Link></li>
            </ul>
          </div>

          <div>
            <p className="mb-4 text-[12px] font-semibold uppercase tracking-wider text-kite-gold">Resources</p>
            <ul className="flex flex-col gap-2.5 text-[14px] text-warm-ivory/80">
              <li><Link href="/#faq" className="hover:text-warm-ivory">FAQs</Link></li>
              <li><Link href="/design" className="hover:text-warm-ivory">Design tokens</Link></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 pt-8 text-[14px] text-warm-ivory/75 sm:flex-row">
          <p>© 2026 TradieKite Pty Ltd · tradiekite.com.au</p>
          <p>Australia (English · AUD $ · 0% customer payment cut)</p>
        </div>
      </div>
    </footer>
  );
}
