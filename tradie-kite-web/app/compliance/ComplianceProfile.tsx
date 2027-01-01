"use client";

import { useEffect, useState } from "react";
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";

type Profile = {
  businessName: string;
  holder: string;
  abn: string | null;
  timezone: string;
  documents: Array<{ label: string; issuer: string | null; number: string | null; expiresAt: string }>;
};

function Unavailable() {
  return <p role="alert">This profile is unavailable. Ask the business for a current link.</p>;
}

export function ComplianceProfile() {
  const token = useCustomerFragment();
  if (token === null) return <p role="status">Checking credentials…</p>;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return <Unavailable />;
  return <ProfileView key={token} token={token} />;
}

async function savePdf(token: string, signal?: AbortSignal) {
  const res = await customerRequest("/public/compliance/pdf", token, { signal });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("application/pdf")) throw new Error();
  const blob = await res.blob();
  if (signal?.aborted || window.location.hash.slice(1) !== token) return;
  const link = document.createElement("a");
  link.download = "TradieKite-compliance.pdf";
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function ProfileView({ token }: { token: string }) {
  const [profile, setProfile] = useState<Profile | null>();
  const [download, setDownload] = useState<"idle" | "busy" | "error">("idle");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await customerRequest("/public/compliance", token, { signal });
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (!signal.aborted) setProfile(data);
      } catch {
        if (!signal.aborted) setProfile(null);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("download") !== "pdf") return;
    const controller = new AbortController();
    savePdf(token, controller.signal).catch(() => {
      if (!controller.signal.aborted) setDownload("error");
    });
    return () => controller.abort();
  }, [token]);

  if (profile === undefined) return <p role="status">Checking credentials…</p>;
  if (!profile) return <Unavailable />;
  const date = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: profile.timezone });
  return (
    <article className="space-y-6 [overflow-wrap:anywhere]">
      <header className="rounded-2xl bg-deep-forest p-6 text-white">
        <h2 className="font-headline text-2xl font-bold">{profile.businessName}</h2>
        {profile.abn && <p className="mt-1 text-sm">ABN {profile.abn}</p>}
        <p className="mt-5 text-sm">Certificate holder</p>
        <p className="text-lg font-semibold">{profile.holder}</p>
      </header>
      <section aria-labelledby="credentials">
        <h2 id="credentials" className="mb-3 text-lg font-semibold">Verified &amp; unexpired</h2>
        <ul className="divide-y divide-black/10 rounded-2xl border border-black/10 bg-white px-5">
          {profile.documents.map((item, i) => (
            <li key={i} className="flex flex-col gap-2 py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div>
                <h3 className="font-semibold">{item.label}</h3>
                {item.issuer && <p className="mt-1 text-sm">{item.issuer}</p>}
                {item.number && <p className="mt-1 text-sm">{item.number}</p>}
              </div>
              <p className="shrink-0 text-sm">Expires <time className="font-semibold" dateTime={item.expiresAt}>{date.format(new Date(item.expiresAt))}</time></p>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="min-h-12 rounded-xl bg-forest-green px-5 py-3 font-semibold text-on-forest-green hover:bg-deep-forest focus-visible:outline-2 focus-visible:outline-offset-4"
          disabled={download === "busy"} onClick={async () => {
            setDownload("busy");
            try { await savePdf(token); setDownload("idle"); }
            catch { setDownload("error"); }
          }}>{download === "busy" ? "Preparing PDF…" : "Download PDF"}</button>
        <p className="max-w-sm text-sm">The PDF is a snapshot. Open this link again to check the latest credentials.</p>
      </div>
      {download === "error" && <p role="alert">Could not download this profile. Check that the link is still valid.</p>}
    </article>
  );
}
