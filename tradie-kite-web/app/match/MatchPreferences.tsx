"use client";

import { useState, useEffect, useRef } from "react";
import catalog from "../../../packages/domain/trade-specialties.json";

export type Origin = { lat: number; lng: number };

function suggest(options: Record<string, string[]>, text: string) {
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const found = Object.entries(options).filter(([, terms]) =>
    terms.some((term) => new RegExp("\\b" + term + "s?\\b").test(words)),
  );
  return found.length === 1 ? found[0][0] : null;
}

export function Specialty({
  trade,
  text,
  value,
  select,
}: {
  trade: keyof typeof catalog;
  text: string;
  value: string;
  select: (s: string) => void;
}) {
  const options = catalog[trade];
  const hint = suggest(options, text);
  return (
    <section className="grid gap-3">
      <label className="grid gap-2 font-semibold">
        Specialty (optional)
        <select className="input" value={value} onChange={(e) => select(e.target.value)}>
          <option value="">No preference</option>
          {Object.keys(options).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <div role="status">
        {hint && !value && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-soft-sage p-3 text-forest-green">
            <span>Suggested from your description</span>
            <button className="btn btn-o min-h-12" type="button" onClick={() => select(hint)}>
              Use {hint.toLowerCase()}
            </button>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-green">
        Only your chosen specialty is used for matching. Your description stays in this tab until you send a
        job request.
      </p>
    </section>
  );
}

export function JobLocation({
  origin,
  select,
}: {
  origin: Origin | null;
  select: (o: Origin | null) => void;
}) {
  const [notice, setNotice] = useState("");
  const [locating, setLocating] = useState(false);
  const pending = useRef(false);
  useEffect(
    () => () => {
      pending.current = false;
    },
    [],
  );
  function locate() {
    if (!navigator.geolocation) {
      setNotice("Location is unavailable. Continue with your suburb.");
      return;
    }
    pending.current = true;
    setLocating(true);
    setNotice("");
    function failed() {
      if (!pending.current) return;
      setNotice("We couldn’t use your location. Continue with your suburb or try again.");
      setLocating(false);
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!pending.current) return;
        const { latitude, longitude } = coords;
        if (!(latitude >= -45 && latitude <= -9 && longitude >= 110 && longitude <= 155)) return failed();
        select({ lat: Number(latitude.toFixed(3)), lng: Number(longitude.toFixed(3)) });
        setLocating(false);
      },
      failed,
      { timeout: 8000, enableHighAccuracy: false },
    );
  }
  return (
    <section className="grid gap-3 rounded-2xl bg-soft-sage p-4">
      <h2 className="font-semibold text-forest-green">At the job site?</h2>
      <p>
        Optionally share your approximate location to estimate straight-line distances to public service area
        pins.
      </p>
      <button
        className="btn btn-o min-h-12 justify-self-start whitespace-normal"
        disabled={locating}
        type="button"
        onClick={origin ? () => select(null) : locate}
      >
        {origin ? "Remove location" : locating ? "Locating…" : "Use my location"}
      </button>
      <p className="empty:hidden" role="status">
        {origin ? "Approximate location selected." : notice}
      </p>
    </section>
  );
}
