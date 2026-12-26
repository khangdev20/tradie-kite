"use client";

import { useState, type FormEvent } from "react";
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";

export function ReviewForm() {
  const fragment = useCustomerFragment();
  if (fragment === null) return <p role="status">Loading review…</p>;
  const match = /^([a-f0-9-]{36})\/([A-Za-z0-9_-]{43})$/i.exec(fragment);
  if (!match) return <p role="alert">This link is incomplete. Ask your tradie for a new review link.</p>;
  return <Form key={fragment} jobId={match[1]} token={match[2]} />;
}

function Form({ jobId, token }: { jobId: string; token: string }) {
  const [state, setState] = useState<"ready" | "sending" | "done" | "unavailable">("ready");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "ready") return;
    const form = new FormData(event.currentTarget);
    const reviewText = String(form.get("reviewText")).trim();
    if (reviewText.length < 10) return setError("Write at least 10 characters about the service.");
    setError("");
    setState("sending");
    try {
      const response = await customerRequest("/reviews", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, rating: Number(form.get("rating")), reviewText }),
      });
      if ([401, 404, 409].includes(response.status)) return setState("unavailable");
      if (response.status !== 201 || !(await response.json()).data?.id) throw new Error();
      setState("done");
    } catch {
      setState("ready");
      setError("We couldn’t confirm your review. Check your connection and try again.");
    }
  }

  if (state === "done") return <p role="status">Thanks. Your review has been published.</p>;
  if (state === "unavailable") return <p role="alert">This link has expired or a review already exists. Contact your tradie for help.</p>;
  return (
    <form onSubmit={submit} className="grid gap-4">
      <p>Your review will be public. Leave out addresses, phone numbers and other private details.</p>
      <label className="grid gap-2 font-semibold">
        Rating out of 5
        <select required name="rating" defaultValue="" className="min-h-12 rounded-lg border p-3">
          <option value="" disabled>Choose a rating</option>
          {[5, 4, 3, 2, 1].map(n => <option key={n}>{n}</option>)}
        </select>
      </label>
      <label className="grid gap-2 font-semibold">
        Your review (10 to 2,000 characters)
        <textarea required name="reviewText" minLength={10} maxLength={2000} rows={5} className="min-w-0 rounded-lg border p-3" />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={state === "sending"} className="min-h-12 rounded-xl bg-forest-green p-3 font-bold text-warm-ivory">
        {state === "sending" ? "Publishing…" : "Publish review"}
      </button>
    </form>
  );
}
