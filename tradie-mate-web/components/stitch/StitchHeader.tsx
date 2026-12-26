"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { StitchLogo } from "./StitchLogo";
import { StitchIcon } from "./StitchIcon";

const INDUSTRIES = [
  { label: "Plumbing", slug: "Plumbing" },
  { label: "Electrical", slug: "Electrical" },
  { label: "Carpentry", slug: "Carpentry" },
  { label: "Building", slug: "Building" },
  { label: "Landscaping", slug: "Landscaping" },
  { label: "Air conditioning", slug: "Air conditioning" },
  { label: "Painting", slug: "Painting" },
  { label: "General maintenance", slug: "General maintenance" },
];

export function StitchHeader() {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<"product" | "industries" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);
  const productBtnRef = useRef<HTMLButtonElement>(null);
  const industriesBtnRef = useRef<HTMLButtonElement>(null);
  const mobileBtnRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (mobileOpen) {
          setMobileOpen(false);
          mobileBtnRef.current?.focus();
        } else if (openMenu) {
          const trigger = openMenu === "product" ? productBtnRef.current : industriesBtnRef.current;
          setOpenMenu(null);
          trigger?.focus();
        }
      }
    }
    function handleClickOutside(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openMenu, mobileOpen]);

  useEffect(() => {
    if (mobileOpen) {
      mobileCloseRef.current?.focus();
    }
  }, [mobileOpen]);

  const navLinkClass = (href: string) => {
    const active = pathname === href || (href !== "/" && pathname?.startsWith(href));
    return `inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
      active
        ? "bg-soft-sage text-forest-green"
        : "text-ink hover:bg-soft-sage hover:text-forest-green"
    }`;
  };

  return (
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-border bg-warm-ivory/95 backdrop-blur-sm">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-6">
        <StitchLogo variant="light" />

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          <div className="relative">
            <button
              ref={productBtnRef}
              type="button"
              aria-expanded={openMenu === "product"}
              aria-controls="mega-menu-product"
              onClick={() => setOpenMenu(openMenu === "product" ? null : "product")}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                openMenu === "product"
                  ? "bg-soft-sage text-forest-green"
                  : "text-ink hover:bg-soft-sage hover:text-forest-green"
              }`}
            >
              <span>Product</span>
              <StitchIcon
                name="chevron-down"
                size={16}
                className={`transition-transform ${openMenu === "product" ? "rotate-180" : ""}`}
              />
            </button>

            {openMenu === "product" && (
              <div
                id="mega-menu-product"
                className="absolute left-0 top-full z-50 mt-2 w-[780px] max-w-[calc(100vw-3rem)] rounded-2xl border border-border bg-surface-elevated p-4 shadow-elevated"
              >
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-green">
                      On the tools
                    </span>
                    <Link
                      href="/#walkthrough"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="calendar" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Jobs &amp; scheduling</p>
                        <p className="text-[13px] leading-snug text-muted-green">Book jobs, plan your day, and work offline on site.</p>
                      </div>
                    </Link>
                    <Link
                      href="/track/demo-tk-4821"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="car" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Customer arrival tracking</p>
                        <p className="text-[13px] leading-snug text-muted-green">Send live ETA updates with one tap before you drive.</p>
                      </div>
                    </Link>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-green">
                      Getting paid
                    </span>
                    <Link
                      href="/#benefits"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="receipt" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Quotes &amp; GST invoices</p>
                        <p className="text-[13px] leading-snug text-muted-green">Send itemised quotes and convert them to invoices fast.</p>
                      </div>
                    </Link>
                    <Link
                      href="/#payments"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="contactless" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Payments &amp; Tap to Pay</p>
                        <p className="text-[13px] leading-snug text-muted-green">Accept cards, Apple Pay, and online payment links.</p>
                      </div>
                    </Link>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-green">
                      Customer discovery
                    </span>
                    <Link
                      href="/find"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="search" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Find a verified tradie</p>
                        <p className="text-[13px] leading-snug text-muted-green">Browse local licence-checked tradies with real availability.</p>
                      </div>
                    </Link>
                    <Link
                      href="/match"
                      onClick={() => setOpenMenu(null)}
                      className="group flex min-h-[44px] items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-soft-sage"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-sage text-forest-green transition-colors group-hover:bg-surface-elevated">
                        <StitchIcon name="sparkles" size={22} />
                      </span>
                      <div>
                        <p className="font-title text-[14px] font-bold text-forest-green">Smart Matching</p>
                        <p className="text-[13px] leading-snug text-muted-green">Tell us what needs doing and compare your top 3 matches.</p>
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              ref={industriesBtnRef}
              type="button"
              aria-expanded={openMenu === "industries"}
              aria-controls="dropdown-industries"
              onClick={() => setOpenMenu(openMenu === "industries" ? null : "industries")}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                openMenu === "industries"
                  ? "bg-soft-sage text-forest-green"
                  : "text-ink hover:bg-soft-sage hover:text-forest-green"
              }`}
            >
              <span>Industries</span>
              <StitchIcon
                name="chevron-down"
                size={16}
                className={`transition-transform ${openMenu === "industries" ? "rotate-180" : ""}`}
              />
            </button>

            {openMenu === "industries" && (
              <div
                id="dropdown-industries"
                className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-surface-elevated p-3 shadow-elevated"
              >
                <div className="grid grid-cols-1 gap-1">
                  {INDUSTRIES.map((item) => (
                    <Link
                      key={item.label}
                      href={`/find?trade=${encodeURIComponent(item.slug)}`}
                      onClick={() => setOpenMenu(null)}
                      className="flex min-h-[44px] items-center justify-between rounded-xl px-3 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-soft-sage hover:text-forest-green"
                    >
                      <span>{item.label}</span>
                      <StitchIcon name="arrow-right" size={16} className="text-muted-green" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link href="/find" className={navLinkClass("/find")}>
            Find a Tradie
          </Link>
          <Link href="/match" className={navLinkClass("/match")}>
            Smart Match
          </Link>
          <Link href="/for-tradies" className={navLinkClass("/for-tradies")}>
            For Tradies
          </Link>
          <Link href="/#pricing" className={navLinkClass("/#pricing")}>
            Pricing
          </Link>
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/sign-in"
            className="hidden min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-[15px] font-semibold text-forest-green transition-colors hover:bg-soft-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green sm:inline-flex"
          >
            Sign in
          </Link>
          <Link
            href="/join"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-forest-green px-5 py-2.5 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-warm-ivory sm:px-6"
          >
            Start free
          </Link>
          <button
            ref={mobileBtnRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green transition-colors hover:bg-soft-sage lg:hidden"
          >
            <StitchIcon name="menu" size={22} />
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex justify-end bg-deep-forest/60 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileOpen(false);
              mobileBtnRef.current?.focus();
            }
          }}
        >
          <div className="flex h-full w-full max-w-sm flex-col bg-warm-ivory p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <StitchLogo variant="light" size="sm" />
              <button
                ref={mobileCloseRef}
                type="button"
                aria-label="Close navigation menu"
                onClick={() => {
                  setMobileOpen(false);
                  mobileBtnRef.current?.focus();
                }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green hover:bg-soft-sage"
              >
                <StitchIcon name="close" size={20} />
              </button>
            </div>

            <nav aria-label="Mobile menu" className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto">
              {[
                { href: "/", label: "Home" },
                { href: "/find", label: "Find a Tradie" },
                { href: "/match", label: "Smart Match" },
                { href: "/for-tradies", label: "For Tradies" },
                { href: "/book", label: "Request a booking" },
                { href: "/track/demo-tk-4821", label: "Live tracking demo" },
                { href: "/#pricing", label: "Pricing" },
                { href: "/#faq", label: "FAQs" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[48px] items-center justify-between rounded-xl px-3 text-[16px] font-semibold text-ink hover:bg-soft-sage hover:text-forest-green"
                >
                  <span>{item.label}</span>
                  <StitchIcon name="arrow-right" size={18} className="text-muted-green" />
                </Link>
              ))}
            </nav>

            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
              <Link
                href="/sign-in"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-surface-elevated px-5 text-[15px] font-semibold text-forest-green hover:bg-soft-sage"
              >
                Sign in
              </Link>
              <Link
                href="/join"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-forest-green px-5 text-[15px] font-semibold text-warm-ivory hover:bg-deep-forest"
              >
                Start free
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
