import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page unavailable | TradieKite",
};

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-lg flex-col items-start justify-center gap-5 px-5 py-12 [overflow-wrap:anywhere]">
      <p className="font-bold text-forest-green">TradieKite · 404</p>
      <h1 className="font-headline text-3xl font-bold">This page is unavailable</h1>
      <p>Check the link or return to the homepage.</p>
      <Link
        href="/"
        className="inline-flex max-w-full min-h-12 items-center rounded-xl bg-forest-green px-5 py-3 font-semibold text-warm-ivory focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-green"
      >
        Back to homepage
      </Link>
    </main>
  );
}
