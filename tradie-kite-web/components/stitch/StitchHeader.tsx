"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { StartFreeLink } from "./HomeActions";
import { StitchLogo } from "./StitchLogo";
import { StitchIcon } from "./StitchIcon";
import { directoryHref, tradeCodes, tradeLabels } from "@/lib/public-tradies";

// Next restores scroll on Back, but the original link may have been unmounted.
function useHomeActionFocus(homePage: boolean) {
  useEffect(() => {
    if (!homePage) return;
    // Native links like the skip link create hash entries without Next's history state.
    const pageState = history.state;
    let pendingRestore = 0;

    function remember(event: MouseEvent) {
      if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[data-home-action]");
      if (!link) return;
      history.replaceState(
        { ...(history.state ?? pageState), homeAction: link.dataset.homeAction },
        "",
      );
    }

    function restore() {
      const { homeAction, ...state } = history.state ?? {};
      if (!homeAction || location.pathname !== "/") return;
      const links = document.querySelectorAll<HTMLAnchorElement>("a[data-home-action]");
      const target = Array.from(links).find(
        (link) => link.dataset.homeAction === homeAction && link.getClientRects().length,
      );
      // An immediate Back can fire before Next has made the home page visible again.
      if (!target) return;
      // On Back, a fragment can put the trade links below the viewport again.
      // Let native focus bring just the returning directory link into view.
      const returningToTrade = location.hash && target.closest("#industries");
      target.focus({ preventScroll: !returningToTrade });
      if (document.activeElement === target) history.replaceState(state, "");
    }

    function restoreAfterNavigation() {
      // Both the browser and Next can focus a fragment after popstate or a page remount.
      cancelAnimationFrame(pendingRestore);
      if (location.hash) pendingRestore = requestAnimationFrame(restore);
      else restore();
    }

    restoreAfterNavigation();
    document.addEventListener("click", remember, true);
    window.addEventListener("popstate", restoreAfterNavigation);
    return () => {
      cancelAnimationFrame(pendingRestore);
      document.removeEventListener("click", remember, true);
      window.removeEventListener("popstate", restoreAfterNavigation);
    };
  }, [homePage]);
}

export function StitchHeader() {
  const pathname = usePathname();
  const homePage = pathname === "/";
  useHomeActionFocus(homePage);
  const [openMenu, setOpenMenu] = useState<"product" | "industries" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);
  const productBtnRef = useRef<HTMLButtonElement>(null);
  const industriesBtnRef = useRef<HTMLButtonElement>(null);
  const mobileBtnRef = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (openMenu) {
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
  }, [openMenu]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 72rem)");
    const closeMenus = () => {
      setOpenMenu(null);
      drawer.current?.close();
    };
    desktop.addEventListener("change", closeMenus);
    return () => desktop.removeEventListener("change", closeMenus);
  }, []);

  const navLinkClass = (href: string) => {
    const active = pathname === href || (href !== "/" && pathname?.startsWith(href));
    return `inline-flex min-h-[44px] items-center rounded-xl px-2 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green xl:px-4 ${
      active
        ? "bg-soft-sage text-forest-green"
        : "text-ink hover:bg-soft-sage hover:text-forest-green"
    }`;
  };

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-2 z-50 mx-auto w-[calc(100%-1rem)] max-w-[1280px] shrink-0 rounded-2xl border border-border bg-surface-elevated/95 backdrop-blur-md sm:top-4 sm:w-[calc(100%-2rem)]"
      >
        <div className="mx-auto flex min-h-[62px] max-w-[1280px] items-center justify-between gap-1 px-2 sm:min-h-[70px] sm:gap-4 sm:px-6 max-[23rem]:px-1 max-[23rem]:[&>a]:px-0">
          <StitchLogo variant="light" />

          {/* Desktop navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 min-[72rem]:flex">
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
                  className="tm-popover-enter absolute left-0 top-full z-50 mt-2 w-[780px] max-w-[calc(100vw-3rem)] rounded-2xl border border-border bg-surface-elevated p-4 shadow-elevated"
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
                          <p className="font-title text-[14px] font-bold text-forest-green">
                            Jobs &amp; scheduling
                          </p>
                          <p className="text-[13px] leading-snug text-muted-green">
                            Plan your day and save job notes offline.
                          </p>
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
                          <p className="font-title text-[14px] font-bold text-forest-green">
                            Customer arrival tracking
                          </p>
                          <p className="text-[13px] leading-snug text-muted-green">
                            Share a live trip link on Solo. See the demo.
                          </p>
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
                          <p className="font-title text-[14px] font-bold text-forest-green">
                            Quotes &amp; GST invoices
                          </p>
                          <p className="text-[13px] leading-snug text-muted-green">
                            Share quotes and issue invoices for the work done.
                          </p>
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
                          <p className="font-title text-[14px] font-bold text-forest-green">
                            Payments &amp; Tap to Pay
                          </p>
                          <p className="text-[13px] leading-snug text-muted-green">
                            Share a card payment link or tap on eligible phones.
                          </p>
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
                          <p className="font-title text-[14px] font-bold text-forest-green">
                            Find a local tradie
                          </p>
                          <p className="text-[13px] leading-snug text-muted-green">
                            Compare local profiles and request a booking.
                          </p>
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
                          <p className="text-[13px] leading-snug text-muted-green">
                            Describe your job and compare up to three matches.
                          </p>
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
                  className="tm-popover-enter absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-surface-elevated p-3 shadow-elevated"
                >
                  <div className="grid grid-cols-1 gap-1">
                    {tradeCodes.map((code) => (
                      <Link
                        key={code}
                        href={directoryHref(code)}
                        onClick={() => setOpenMenu(null)}
                        className="flex min-h-[44px] items-center justify-between rounded-xl px-3 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-soft-sage hover:text-forest-green"
                      >
                        <span>{tradeLabels[code]}</span>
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
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <Link
              href="/sign-in"
              data-home-action={homePage ? "sign-in" : undefined}
              className="hidden min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-[15px] font-semibold text-forest-green transition-colors hover:bg-soft-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green sm:inline-flex"
            >
              Sign in
            </Link>
            <StartFreeLink placement="header" />
            <button
              ref={mobileBtnRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-haspopup="dialog"
              onClick={() => {
                mobileBtnRef.current?.focus({ preventScroll: true });
                drawer.current?.showModal();
                setMobileOpen(true);
                mobileCloseRef.current?.focus({ preventScroll: true });
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green transition-colors hover:bg-soft-sage min-[72rem]:hidden"
            >
              <StitchIcon name="menu" size={22} />
            </button>
          </div>
        </div>
      </header>
      <dialog
        ref={drawer}
        id="mobile-nav-drawer"
        aria-label="Mobile navigation"
        aria-modal="true"
        className="tm-drawer-dialog fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none justify-end overflow-clip border-0 bg-transparent p-0 open:flex backdrop:bg-deep-forest/60"
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).closest("a"))
            drawer.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          // WebKit can skip links when full keyboard access is off.
          const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button"));
          const index = stops.indexOf(document.activeElement as HTMLElement);
          event.preventDefault();
          stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
        }}
      >
        <div className="tm-drawer-panel flex h-full w-full max-w-sm flex-col bg-warm-ivory p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <StitchLogo variant="light" size="sm" />
            <button
              ref={mobileCloseRef}
              type="button"
              aria-label="Close navigation menu"
              onClick={() => {
                drawer.current?.close();
                mobileBtnRef.current?.focus();
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green hover:bg-soft-sage"
            >
              <StitchIcon name="close" size={20} />
            </button>
          </div>

          <nav
            aria-label="Mobile menu"
            className="my-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain p-1"
          >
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
                className="flex min-h-[48px] items-center justify-between rounded-xl px-3 text-[16px] font-semibold text-ink hover:bg-soft-sage hover:text-forest-green"
              >
                <span>{item.label}</span>
                <StitchIcon name="arrow-right" size={18} className="text-muted-green" />
              </Link>
            ))}
          </nav>

          <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Link
              href="/sign-in"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-surface-elevated px-5 text-[15px] font-semibold text-forest-green hover:bg-soft-sage"
            >
              Sign in
            </Link>
            <StartFreeLink placement="header" />
          </div>
        </div>
      </dialog>
    </>
  );
}
