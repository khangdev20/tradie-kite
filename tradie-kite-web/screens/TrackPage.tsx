"use client";

// Customer live tracking (ADR-0055 + ADR-0076 Stitch Brand Pack 01A).
// Public, no account: the link token is the only key. Preserves 100% live polling & Mapbox wiring.
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";
import { useId, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import mapboxgl from "mapbox-gl";
import { MapPanel, AppButton, EmptyState } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { ApiError } from "@/lib/api";
import { decodePolyline } from "@/lib/polyline";
import "mapbox-gl/dist/mapbox-gl.css";

type LatLng = { latitude: number; longitude: number };

type TrackData = {
  tradieName: string;
  tradieFirstName: string;
  plateDisplay: string;
  status: string;
  jobTitle: string;
  isActive: boolean;
  isStale: boolean;
  latitude: number | null;
  longitude: number | null;
  etaSeconds: number | null;
  distanceRemainingMeters: number | null;
  routePolyline: string | null;
  updatedAt: string | null;
  arrivedAt: string | null;
  destination: LatLng | null;
};

type Phase = "on_the_way" | "arrived" | "working" | "done" | "cancelled" | "not_started";

const TRADIE_COLOR = "#104B38"; // Brand Pack 01A Forest Green
const HOME_COLOR = "#142D24"; // Brand Pack 01A Ink

const DEMO_TRACK_DATA: TrackData = {
  tradieName: "Dave Nguyen · Dave's Plumbing Co.",
  tradieFirstName: "Dave",
  plateDisplay: "White Toyota HiLux · 482-TKQ",
  status: "COMMUTING",
  jobTitle: "Kitchen tap replacement · #TK-4821",
  isActive: true,
  isStale: false,
  latitude: -27.4598,
  longitude: 153.0042,
  etaSeconds: 720,
  distanceRemainingMeters: 2400,
  // Encoded Paddington QLD route polyline from Given Tce to Latrobe Tce
  routePolyline: "rfagDyknd\\`@v@`@p@f@p@n@bAj@~@",
  updatedAt: new Date().toISOString(),
  arrivedAt: null,
  destination: { latitude: -27.4609, longitude: 152.9994 },
};

function phaseOf(status: string): Phase {
  switch (status) {
    case "COMMUTING":
      return "on_the_way";
    case "ARRIVED":
      return "arrived";
    case "IN_PROGRESS":
      return "working";
    case "COMPLETED":
    case "INVOICED":
      return "done";
    case "CANCELLED":
      return "cancelled";
    default:
      return "not_started";
  }
}

function pollInterval(data: TrackData | undefined): number | false {
  if (!data) return 10_000;
  const phase = phaseOf(data.status);
  if (phase === "on_the_way") return 10_000;
  if (phase === "arrived" || phase === "working" || phase === "not_started") return 30_000;
  return false;
}

function headline(phase: Phase, name: string): string {
  switch (phase) {
    case "on_the_way":
      return `${name} is on the way`;
    case "arrived":
      return `${name} has arrived`;
    case "working":
      return `${name} is working on your job`;
    case "done":
      return "Your job is complete";
    case "cancelled":
      return "This visit was cancelled";
    default:
      return `${name} isn't on the way yet`;
  }
}

function formatDistance(meters: number): string {
  return meters < 1000
    ? `${Math.max(50, Math.round(meters / 50) * 50)} m`
    : `${(meters / 1000).toFixed(1)} km`;
}

function formatClock(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

function useSecondsSince(iso: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, [iso]);
  if (!iso) return null;
  return Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
}

function TrackMap({
  tradie,
  destination,
  polyline,
  tradieName,
  reducedMotion,
}: {
  tradie: LatLng | null;
  destination: LatLng | null;
  polyline: string | null;
  tradieName: string;
  reducedMotion: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const tradieMarker = useRef<mapboxgl.Marker | null>(null);
  const homeMarker = useRef<mapboxgl.Marker | null>(null);
  const framed = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const start = tradie ?? destination;

  useEffect(() => {
    const accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!containerRef.current || mapRef.current || !accessToken || !start) return;
    mapboxgl.accessToken = accessToken;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [start.longitude, start.latitude],
      zoom: 13,
    });
    map.getCanvas().setAttribute("aria-label", `Map showing ${tradieName}'s location and your address`);
    map.on("load", () => setLoaded(true));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      tradieMarker.current = null;
      homeMarker.current = null;
      framed.current = false;
      setLoaded(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start === null, tradieName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!destination) {
      homeMarker.current?.remove();
      homeMarker.current = null;
      return;
    }
    if (!homeMarker.current) {
      homeMarker.current = new mapboxgl.Marker({ color: HOME_COLOR })
        .setLngLat([destination.longitude, destination.latitude])
        .addTo(map);
      homeMarker.current.getElement().setAttribute("aria-label", "Your address");
    } else {
      homeMarker.current.setLngLat([destination.longitude, destination.latitude]);
    }
  }, [destination?.latitude, destination?.longitude, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!tradie) {
      tradieMarker.current?.remove();
      tradieMarker.current = null;
      return;
    }
    const lngLat: [number, number] = [tradie.longitude, tradie.latitude];
    if (!tradieMarker.current) {
      tradieMarker.current = new mapboxgl.Marker({ color: TRADIE_COLOR }).setLngLat(lngLat).addTo(map);
      tradieMarker.current.getElement().setAttribute("aria-label", `${tradieName}'s location`);
    } else {
      tradieMarker.current.setLngLat(lngLat);
    }

    const duration = reducedMotion ? 0 : 800;
    if (!framed.current && destination) {
      const bounds = new mapboxgl.LngLatBounds(lngLat, lngLat).extend([
        destination.longitude,
        destination.latitude,
      ]);
      map.fitBounds(bounds, { padding: 56, maxZoom: 15, duration });
      framed.current = true;
    } else if (!map.getBounds()?.contains(lngLat)) {
      map.easeTo({ center: lngLat, duration });
    }
  }, [tradie?.latitude, tradie?.longitude, destination?.latitude, destination?.longitude, reducedMotion, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const coordinates = polyline ? decodePolyline(polyline) : [];
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates },
    };
    const source = map.getSource("route") as mapboxgl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource("route", { type: "geojson", data });
    map.addLayer({
      id: "route",
      type: "line",
      source: "route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": TRADIE_COLOR, "line-width": 5, "line-opacity": 0.8 },
    });
  }, [polyline, loaded]);

  return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
}

const PHASE_STEPS: Array<{ key: Phase; label: string }> = [
  { key: "on_the_way", label: "On the way" },
  { key: "arrived", label: "Arrived" },
  { key: "working", label: "Working" },
  { key: "done", label: "Complete" },
];

function phaseStepIndex(phase: Phase): number {
  const idx = PHASE_STEPS.findIndex((s) => s.key === phase);
  return idx === -1 ? 0 : idx;
}

export function TrackPage() {
  const params = useParams<{ token: string }>();
  const fragment = useCustomerFragment();
  const demo = params?.token === "demo-tk-4821";
  const token = params?.token === "live" ? fragment : "";
  return <TrackingView key={token} token={token} isDemoToken={demo} />;
}

function TrackingView({ token, isDemoToken }: { token: string | null; isDemoToken: boolean }) {
  const instance = useId();
  const valid = !!token && /^[A-Za-z0-9_-]{43}$/.test(token);
  const reducedMotion = usePrefersReducedMotion();

  const { data: apiData, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["track", instance],
    gcTime: 0,
    queryFn: async ({ signal }): Promise<TrackData> => {
      const response = await customerRequest("/public/track/live", token ?? "", { signal });
      if (!response.ok) throw new ApiError("Tracking unavailable", response.status);
      return (await response.json()).data;
    },
    enabled: valid && !isDemoToken,
    refetchInterval: (query) => (isDemoToken ? false : pollInterval(query.state.data)),
    retry: (failureCount, err) => !(err instanceof ApiError && err.status < 500) && failureCount < 2,
  });

  const data = isDemoToken ? DEMO_TRACK_DATA : apiData;
  const secondsSince = useSecondsSince(data?.isActive ? data.updatedAt : null);
  const rawMapToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() || "";
  const hasMapToken = rawMapToken.startsWith("pk.");

  if ((token === null || isLoading) && !isDemoToken) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-14 sm:px-6" role="status" aria-label="Loading tracking">
        <div className="tm-skeleton h-40 w-full" />
        <div className="tm-skeleton mt-6 h-80 w-full" />
      </div>
    );
  }

  if ((error || !data) && !isDemoToken) {
    const gone = !valid || (error instanceof ApiError && (error.status === 404 || error.status === 410));
    return (
      <div className="mx-auto max-w-2xl px-5 py-20 sm:px-6">
        <h1 className="sr-only">Live job tracking</h1>
        <EmptyState
          title={gone ? "Tracking link expired or invalid" : "Tracking is unavailable right now"}
          description={
            gone
              ? "Ask your tradie to share a fresh tracking link."
              : "Check your connection and try again in a moment."
          }
          action={
            gone ? undefined : (
              <AppButton variant="secondary" size="sm" onClick={() => refetch()}>
                <Icon name="sync" size={14} />
                Try again
              </AppButton>
            )
          }
        />
      </div>
    );
  }

  const activeData = data!;
  const name = activeData.tradieFirstName || activeData.tradieName || "Your tradie";
  const phase = phaseOf(activeData.status);
  const tradie =
    activeData.latitude !== null && activeData.longitude !== null
      ? { latitude: activeData.latitude, longitude: activeData.longitude }
      : null;
  const onTheWay = phase === "on_the_way";
  const etaMin =
    onTheWay && activeData.etaSeconds !== null ? Math.max(1, Math.ceil(activeData.etaSeconds / 60)) : null;
  const showMap = hasMapToken && onTheWay && (tradie !== null || activeData.destination !== null);
  const currentStepIdx = phaseStepIndex(phase);

  const statusPill = (() => {
    if (onTheWay && !tradie) return { bg: "bg-warm-sand text-ink", label: "Waiting for location" };
    if (onTheWay && activeData.isStale) return { bg: "bg-warn-pale text-warn-text", label: "Signal lost" };
    if (onTheWay) return { bg: "bg-kite-gold text-forest-green", label: "Live ETA" };
    if (phase === "arrived" || phase === "working")
      return { bg: "bg-kite-gold text-forest-green", label: phase === "arrived" ? "Arrived" : "Working" };
    if (phase === "done") return { bg: "bg-soft-sage text-forest-green", label: "Complete" };
    if (phase === "cancelled") return { bg: "bg-danger-pale text-danger", label: "Cancelled" };
    return { bg: "bg-warm-sand text-ink", label: "Scheduled" };
  })();

  const summary = onTheWay
    ? tradie
      ? etaMin !== null
        ? `${name} is about ${etaMin} minute${etaMin === 1 ? "" : "s"} away.`
        : `${name} is on the way.`
      : `Waiting for ${name}'s location.`
    : `${headline(phase, name)}.`;

  return (
    <div className="mx-auto max-w-[1040px] px-5 py-10 sm:px-6 lg:py-14">
      <p role="status" aria-live="polite" className="sr-only">
        {summary}
      </p>

      {/* Top Forest Green Status Hero */}
      <section
        aria-labelledby="track-heading"
        className="overflow-hidden rounded-[24px] border border-border bg-surface-elevated shadow-elevated"
      >
        <div className="bg-forest-green px-6 py-7 text-warm-ivory sm:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${statusPill.bg}`}>
                  {statusPill.label}
                </span>
                {isDemoToken && (
                  <span className="rounded-full border border-warm-ivory/25 px-3 py-1 text-[12px] font-semibold text-warm-ivory/85">
                    Interactive preview
                  </span>
                )}
              </div>
              <h1
                id="track-heading"
                className="mt-3 font-headline text-[30px] font-extrabold leading-[1.15] sm:text-[38px]"
              >
                {headline(phase, name)}
              </h1>
              <p className="mt-1 text-[15px] text-warm-ivory/80">{activeData.jobTitle}</p>
            </div>

            {etaMin !== null && (
              <div className="rounded-2xl border border-warm-ivory/20 bg-deep-forest px-5 py-3.5 text-right">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-kite-gold">
                  Estimated arrival
                </p>
                <p className="font-display text-[32px] font-extrabold leading-tight tabular-nums text-warm-ivory">
                  ~{etaMin} min
                </p>
              </div>
            )}
          </div>

          {/* 4-step Arrival Progress Bar */}
          {phase !== "cancelled" && (
            <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Visit progress">
              {PHASE_STEPS.map((step, idx) => {
                const done = idx <= currentStepIdx && phase !== "not_started";
                return (
                  <li key={step.key} className="flex flex-col gap-1.5">
                    <div className={`h-1.5 rounded-full ${done ? "bg-kite-gold" : "bg-warm-ivory/20"}`} />
                    <span
                      className={`text-[12px] font-semibold ${
                        done ? "text-warm-ivory" : "text-warm-ivory/80"
                      }`}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Vehicle & Trip Details */}
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <dl className="flex flex-wrap gap-x-10 gap-y-4">
              <div>
                <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                  Tradie &amp; Vehicle
                </dt>
                <dd className="mt-1.5 flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <StitchIcon name="car" size={18} className="text-forest-green" />
                  <span>{activeData.plateDisplay}</span>
                </dd>
              </div>

              {onTheWay && activeData.distanceRemainingMeters !== null && (
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                    Distance away
                  </dt>
                  <dd className="mt-1.5 font-display text-[20px] font-extrabold tabular-nums text-forest-green">
                    {formatDistance(activeData.distanceRemainingMeters)}
                  </dd>
                </div>
              )}

              {phase === "arrived" && activeData.arrivedAt && (
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                    Arrived at
                  </dt>
                  <dd className="mt-1.5 font-display text-[20px] font-extrabold tabular-nums text-forest-green">
                    {formatClock(activeData.arrivedAt)}
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex items-end sm:justify-end">
              {phase !== "done" && phase !== "cancelled" && !isDemoToken && (
                <button type="button" onClick={() => refetch()} disabled={isFetching} className="btn btn-s">
                  <StitchIcon name="sync" size={16} className={isFetching ? "tm-spin-icon" : ""} />
                  <span>{isFetching ? "Refreshing…" : "Refresh status"}</span>
                </button>
              )}
              {isDemoToken && (
                <Link href="/p/daves-plumbing-co?preview=sample" className="btn btn-s">
                  View tradie profile
                </Link>
              )}
            </div>
          </div>

          {onTheWay && !tradie && (
            <p className="mt-4 rounded-xl bg-warm-sand p-3.5 text-[14px] text-ink">
              {name} has started the trip. Their location will show here in a moment.
            </p>
          )}
          {onTheWay && tradie && activeData.isStale && (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-warn-pale p-3.5 text-[14px] text-warn-text">
              <Icon name="wifi-off" size={16} />
              <span>Location hasn&apos;t updated for a minute. {name} may be in a low-signal area.</span>
            </p>
          )}
          {phase === "not_started" && (
            <p className="mt-4 rounded-xl bg-warm-sand p-3.5 text-[14px] text-muted-green">
              This page will update automatically when {name} starts driving to you.
            </p>
          )}
        </div>
      </section>

      {/* Live Mapbox GL Map (when token + live route) OR Preview Route Illustration */}
      {showMap ? (
        <figure className="mt-6">
          <MapPanel height={360}>
            <TrackMap
              tradie={tradie}
              destination={activeData.destination}
              polyline={activeData.routePolyline}
              tradieName={name}
              reducedMotion={reducedMotion}
            />
          </MapPanel>
          <figcaption className="mt-3 text-[13px] text-muted-green">
            {tradie ? `Green pin: ${name}. Dark pin: your address.` : "Dark pin: your address."}{" "}
            {secondsSince !== null
              ? `Updated ${secondsSince < 10 ? "just now" : `${secondsSince} s ago`}. Refreshes every 10 seconds.`
              : "Refreshes every 10 seconds."}
          </figcaption>
        </figure>
      ) : (
        isDemoToken && (
          <figure className="mt-6 overflow-hidden rounded-[24px] border border-border bg-[#E3EFE6] shadow-card">
            <div className="relative h-[300px] w-full">
              <svg className="h-full w-full" viewBox="0 0 800 300" fill="none" aria-hidden="true">
                <path d="M 0 190 L 800 130" stroke="#FFFDF2" strokeWidth="10" />
                <path d="M 180 0 L 310 300" stroke="#FFFDF2" strokeWidth="8" />
                <path d="M 520 0 L 610 300" stroke="#FFFDF2" strokeWidth="8" />
                <path
                  d="M 190 175 C 320 170, 420 155, 580 144"
                  stroke="#104B38"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="10 8"
                />
                <circle cx="190" cy="175" r="14" fill="#104B38" />
                <circle cx="190" cy="175" r="6" fill="#FFCB4B" />
                <circle cx="580" cy="144" r="12" fill="#142D24" />
                <circle cx="580" cy="144" r="5" fill="#FFFDF2" />
              </svg>
              <div className="absolute left-6 top-6 rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-[13px] font-semibold text-forest-green shadow-sm">
                Dave&apos;s HiLux · 2.4 km away
              </div>
              <div className="absolute bottom-6 right-6 rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-[13px] font-semibold text-ink shadow-sm">
                42 Latrobe Terrace, Paddington
              </div>
            </div>
            <figcaption className="border-t border-border bg-surface-elevated px-5 py-3 text-[13px] text-muted-green">
              Sample live route preview. When a tradie taps &ldquo;On my way&rdquo; in the app, live GPS
              updates every 10 seconds on Mapbox.
            </figcaption>
          </figure>
        )
      )}
    </div>
  );
}
