"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";

type Invoice = {
  issuer: string;
  abn: string | null;
  number: string;
  status: "SENT" | "PAID" | "OVERDUE";
  timeZone?: string;
  issuedAt: string;
  paidAt: string | null;
  dueAt: string | null;
  subtotalCents: number;
  gstCents: number;
  totalCents: number;
  paidCents: number;
  canPay: boolean;
  items: Array<{ description: string; quantity: string; totalCents: number }>;
};

const dollars = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const money = (cents: number) => dollars.format(cents / 100);
const primary = "flex min-h-12 w-full items-center justify-center rounded-xl bg-tm-cta px-5 py-3 font-semibold text-white hover:bg-tm-cta-hover disabled:opacity-60";
const secondary = "min-h-12 px-4 py-2 font-medium underline underline-offset-4";

export function CustomerInvoice() {
  const fragment = useCustomerFragment();
  if (fragment === null) return <p role="status">Opening invoice…</p>;
  if (!/^[A-Za-z0-9_-]{43}$/.test(fragment)) return <Unavailable />;
  return <InvoiceView key={fragment} token={fragment} />;
}

function Unavailable() {
  return <section className="text-center"><h1 className="text-xl font-bold">Invoice link unavailable</h1>
    <p className="mt-2 text-tm-muted">Ask your tradie to share a new link.</p></section>;
}

function InvoiceView({ token }: { token: string }) {
  const [invoice, setInvoice] = useState<Invoice>();
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState("");
  const inFlight = useRef<AbortController | null>(null);
  const active = useRef(false);
  const checkingOut = useRef(false);

  const refresh = useCallback(async () => {
    inFlight.current?.abort();
    const abort = new AbortController();
    inFlight.current = abort;
    try {
      const response = await customerRequest("/public/invoice", token, { signal: abort.signal });
      if (response.status === 404 || response.status === 401) {
        if (!abort.signal.aborted) setUnavailable(true);
        return;
      }
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (abort.signal.aborted) return;
      if (data?.currency !== "AUD" || !Number.isSafeInteger(data.totalCents) || !Array.isArray(data.items)) throw new Error();
      setInvoice(data);
      setError("");
    } catch {
      if (!abort.signal.aborted) setError("Couldn’t check the latest payment status. Please try again.");
    }
  }, [token]);

  useEffect(() => {
    active.current = true;
    const onFocus = () => { if (!document.hidden) void refresh(); };
    onFocus();
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      active.current = false;
      inFlight.current?.abort();
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const paid = invoice?.status === "PAID";
  useEffect(() => {
    if (paid || unavailable || !checkout) return;
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 6000);
    const stop = setTimeout(() => clearInterval(timer), 120000);
    return () => { clearInterval(timer); clearTimeout(stop); };
  }, [checkout, paid, unavailable, refresh]);

  async function pay() {
    if (checkingOut.current) return;
    checkingOut.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await customerRequest("/public/invoice/checkout", token, { method: "POST" });
      if (response.status === 409) {
        await refresh();
        setError("Check your payment status before trying again. If you’ve already paid, wait for confirmation.");
        return;
      }
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      const url = new URL(data.url);
      if (url.origin !== "https://checkout.stripe.com" || url.username || url.password) throw new Error();
      if (active.current) setCheckout(url.href);
    } catch {
      setError("Couldn’t open checkout. Please try again or contact your tradie.");
    } finally {
      checkingOut.current = false;
      setBusy(false);
    }
  }

  if (unavailable) return <Unavailable />;
  const retry = <button className={secondary} onClick={refresh}>Check payment status</button>;
  if (!invoice) return error ? <section className="text-center"><h1 className="font-bold">Couldn’t load invoice</h1>{retry}</section>
    : <p role="status" className="text-center">Loading invoice…</p>;
  const amount = paid ? invoice.paidCents : invoice.totalCents - invoice.paidCents;
  const date = (value: string) => new Date(value).toLocaleDateString("en-AU", {
    day: "numeric", month: "short", year: "numeric", timeZone: invoice.timeZone ?? "Australia/Brisbane",
  });
  return (
    <article className="overflow-hidden rounded-2xl border border-tm-hairline bg-white tabular-nums shadow-sm print:border-none print:shadow-none">
      <header className="bg-tm-cta p-6 text-white print:bg-white print:text-black">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-headline text-xl font-bold">{paid ? "Receipt" : "Invoice"}</h1>
          <span className="text-sm">{invoice.number}</span>
        </div>
        <p className="mt-6 text-sm">{paid ? "Paid in full" : "Amount due"} · AUD</p>
        <p className="mt-1 break-words font-headline text-4xl font-bold tracking-tight">{money(amount)}</p>
        <p aria-live="polite" className="mt-2 text-sm">
          {invoice.status === "OVERDUE" && "Overdue · "}
          {paid && invoice.paidAt ? "Paid on " + date(invoice.paidAt) : invoice.dueAt ? "Due " + date(invoice.dueAt) : "Issued " + date(invoice.issuedAt)}
        </p>
      </header>
      <div className="p-6">
        <h2 className="break-words text-lg font-semibold">{invoice.issuer}</h2>
        <p className="text-sm text-tm-muted">{invoice.abn && `ABN ${invoice.abn} · `}Issued {date(invoice.issuedAt)}</p>
        <ul className="my-5 space-y-3 border-y border-dashed border-tm-hairline py-5">
          {invoice.items.map((item, index) => (
            <li key={index} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">{item.description}<span className="block text-tm-muted">Qty {Number(item.quantity)}</span></span>
              <span className="shrink-0 font-medium">{money(item.totalCents)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(invoice.subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt>GST</dt><dd>{money(invoice.gstCents)}</dd></div>
          <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{money(invoice.totalCents)}</dd></div>
        </dl>
        <div className="mt-6 text-center print:hidden">
          {paid ? <><p role="status" className="mb-3 font-semibold text-tm-cta">Payment confirmed</p>
            <button className={primary} onClick={() => window.print()}>Print or save receipt</button></> :
            <>
              {error && <p role="alert" className="mb-3 text-tm-danger-text">{error}</p>}
              {!invoice.canPay ? <p>Contact your tradie to arrange payment.</p> :
                checkout ? <><a className={primary} href={checkout} target="_blank" rel="noreferrer">Continue to Stripe ↗</a>
                  <p role="status" className="mt-3 text-sm text-tm-muted">Opens in a new tab. Return here for your receipt.</p>
                  <button className={secondary} onClick={() => setCheckout("")}>Restart checkout</button></> :
                  <button className={primary} disabled={busy} onClick={pay}>{busy ? "Preparing checkout…" : `Pay ${money(amount)} online`}</button>}
              {retry}
            </>}
        </div>
      </div>
    </article>
  );
}
