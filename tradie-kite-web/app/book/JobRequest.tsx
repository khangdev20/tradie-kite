"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost, ApiError } from "@/lib/api";
import { useMatchDraft } from "@/lib/match-draft";
import { australianMobile } from "@/lib/core-client";
import { displayTradie, type PublicProfile } from "@/lib/public-tradies";

type Props = { slug: string; expectedProfile: string | null };
type Details = { name: string; phone: string; suburb: string; description: string; preferredTime: string };

export function JobRequest({ slug, expectedProfile }: Props) {
  const { results, draft, choose } = useMatchDraft();
  useEffect(() => {
    if (results && (results.slug !== slug || (draft && draft.profileId !== expectedProfile))) {
      choose(null);
    }
  }, [results, draft, slug, expectedProfile, choose]);

  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["request-profile", slug, expectedProfile],
    queryFn: ({ signal }) => apiGet<PublicProfile>(`/public/profiles/${encodeURIComponent(slug)}`, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  if (isPending)
    return (
      <p role="status" className="p-8">
        Loading tradie…
      </p>
    );
  const missing = error instanceof ApiError && error.status === 404;
  if (
    !data ||
    error ||
    data.slug !== slug ||
    !data.acceptsRequests ||
    (expectedProfile && data.id !== expectedProfile)
  ) {
    const retry = error && !missing;
    return (
      <section className="mx-auto max-w-xl space-y-4 p-8">
        <h1 className="font-headline text-3xl font-bold">
          {retry ? "Could not load profile" : "Requests unavailable"}
        </h1>
        {retry ? (
          <button className="btn btn-p" onClick={() => refetch()}>
            Try again
          </button>
        ) : (
          <p>This profile is no longer available for new requests.</p>
        )}
        <Link className="btn btn-s" href="/find">
          Find a tradie
        </Link>
      </section>
    );
  }
  return <RequestForm key={`${data.id}:${data.slug}`} profile={data} expectedProfile={expectedProfile} />;
}

function RequestForm({
  profile,
  expectedProfile,
}: {
  profile: PublicProfile;
  expectedProfile: string | null;
}) {
  const { draft, choose } = useMatchDraft();
  const initial = draft && draft.slug === profile.slug && draft.profileId === expectedProfile ? draft : null;
  const { businessName, trade, slug } = displayTradie(profile);
  const [details, setDetails] = useState<Details>({
    name: "",
    phone: "",
    suburb: initial?.suburb ?? "",
    description: initial?.description ?? "",
    preferredTime: initial?.preferredTime ?? "",
  });
  const [step, setStep] = useState<"details" | "review" | "sent">("details");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const submission = useRef<{ key: string; body: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function field(name: keyof Details) {
    return {
      name,
      value: details[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        event.target.setCustomValidity("");
        setDetails({ ...details, [name]: event.target.value });
      },
    };
  }

  async function submit() {
    if (!consent || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const payload = { ...details, phone: australianMobile(details.phone), consent, profileId: profile.id };
    try {
      const body = JSON.stringify(payload);
      if (submission.current?.body !== body) submission.current = { key: crypto.randomUUID(), body };
      const result = await apiPost<{ reference: string }>(
        `/public/profiles/${encodeURIComponent(slug)}/requests`,
        payload,
        submission.current.key,
      );
      if (!mounted.current) return;
      if (!result?.reference) throw new Error("Missing receipt");
      choose(null);
      setReference(result.reference);
      setStep("sent");
    } catch (failure) {
      if (failure instanceof ApiError && [404, 409].includes(failure.status)) {
        setError(
          "This profile is no longer available for this request. Check the profile before trying again.",
        );
      } else if (failure instanceof ApiError && failure.status === 429) {
        setError("Too many attempts. Wait a minute and try again.");
      } else {
        setError("We couldn’t confirm delivery. Try sending again to check the same request.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-8 sm:py-12">
      <Link
        className="inline-flex min-h-11 items-center font-semibold text-forest-green hover:underline"
        href={`/p/${slug}?profile=${profile.id}`}
      >
        ← {businessName}
      </Link>
      <section className="mt-4 space-y-5 rounded-[24px] border border-border bg-surface-elevated p-5 shadow-card sm:p-8">
        <p className="font-semibold text-muted-green">
          {trade} · {businessName}
        </p>
        <h1 tabIndex={-1} ref={heading} className="font-headline text-3xl font-extrabold text-forest-green">
          {step === "sent" ? "Request sent" : step === "review" ? "Review your request" : "Request a job"}
        </h1>
        {step === "sent" ? (
          <div role="status" className="space-y-5">
            <p>Waiting for {businessName} to respond. You’ll agree on a time directly with the tradie.</p>
            <p className="break-all rounded-xl bg-soft-sage p-4">
              Reference <strong>{reference}</strong>
            </p>
            <Link className="btn btn-s" href="/find">
              Back to Find a Tradie
            </Link>
          </div>
        ) : step === "details" ? (
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              const phone = event.currentTarget.elements.namedItem("phone") as HTMLInputElement;
              if (!australianMobile(details.phone)) {
                phone.setCustomValidity("Enter an Australian mobile number, such as 0412 345 678.");
                phone.reportValidity();
                return;
              }
              setStep("review");
            }}
          >
            <label className="grid gap-2 font-semibold">
              What needs doing?
              <textarea
                {...field("description")}
                className="min-h-32 rounded-xl border border-border p-3 font-normal"
                required
                maxLength={1500}
                onBlur={(e) =>
                  e.target.setCustomValidity(e.target.value.trim() ? "" : "Describe the work you need.")
                }
              />
            </label>
            <label className="grid gap-2 font-semibold">
              Job suburb
              <input
                {...field("suburb")}
                className="input"
                autoComplete="address-level2"
                required
                pattern=".*\S.*"
                maxLength={80}
              />
            </label>
            <label className="grid gap-2 font-semibold">
              Preferred time (optional)
              <input
                {...field("preferredTime")}
                className="input"
                maxLength={100}
                placeholder="For example, Friday after 2 pm"
              />
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="grid gap-2 font-semibold">
                Your name
                <input
                  {...field("name")}
                  className="input"
                  required
                  pattern=".*\S.*"
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
              <label className="grid gap-2 font-semibold">
                Mobile number
                <input
                  {...field("phone")}
                  className="input"
                  type="tel"
                  autoComplete="tel"
                  required
                  maxLength={24}
                />
              </label>
            </div>
            <button className="btn btn-p min-h-[52px]" type="submit">
              Review request
            </button>
            <Link className="btn btn-s" href="/find" onNavigate={() => choose(null)}>
              Cancel request
            </Link>
          </form>
        ) : (
          <form
            className="grid gap-5"
            aria-busy={busy}
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="space-y-3 rounded-2xl bg-warm-sand p-5">
              <p className="whitespace-pre-wrap break-words">{details.description}</p>
              <p>
                {details.suburb} · {details.preferredTime || "Time to be agreed"}
              </p>
              <p>
                {details.name} · {details.phone}
              </p>
            </div>
            <p>Your preferred time is a request. Agree on timing and payment directly with the tradie.</p>
            <label className="flex min-h-12 items-center gap-3">
              <input
                type="checkbox"
                required
                className="size-5 shrink-0 accent-forest-green"
                checked={consent}
                disabled={busy}
                onChange={(event) => setConsent(event.target.checked)}
              />
              I agree to share my contact and job details with {businessName}
            </label>
            <p className="text-[13px] leading-[1.55] text-muted-green">
              Your details are shared with {businessName} to respond to your request. Read our{" "}
              <a
                href="/legal/privacy"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-forest-green underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green"
              >
                Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              and{" "}
              <a
                href="/legal/terms"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-forest-green underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green"
              >
                Terms &amp; Conditions<span className="sr-only"> (opens in a new tab)</span>
              </a>
              .
            </p>
            {error && (
              <p role="alert" className="rounded-xl bg-warm-sand p-3 font-semibold">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                className="btn btn-s min-h-12"
                type="button"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setConsent(false);
                  setStep("details");
                }}
              >
                Edit details
              </button>
              <button className="btn btn-p min-h-12 flex-1" type="submit" disabled={!consent || busy}>
                {busy ? "Sending…" : "Send request"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
