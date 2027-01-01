import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export function useCustomerFragment() {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => null);
}

// Never forward a customer credential to a redirect or a production localhost fallback.
type CustomerPath = "/reviews" | "/public/track/live" | "/public/invoice" | "/public/invoice/checkout"
  | "/public/compliance" | "/public/compliance/pdf"
  | "/public/quote" | "/public/quote/decision" | "/public/quote/checkout";

export function customerRequest(path: CustomerPath, token: string, init: RequestInit) {
  const base = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "development" ? "http://localhost:3032" : "");
  if (!base) throw new Error("Customer service unavailable");
  const headers = new Headers(init.headers);
  headers.set("X-Customer-Link", token);
  return fetch(base + path, { ...init, headers, credentials: "omit", redirect: "error", cache: "no-store" });
}
