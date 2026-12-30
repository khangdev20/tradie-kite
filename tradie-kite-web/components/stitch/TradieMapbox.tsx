"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { rateLabel } from "@/lib/public-tradies";
import { StitchIcon } from "./StitchIcon";

export interface MapPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface TradieMapboxProps {
  tradies: {
    slug: string;
    businessName: string;
    suburb: string;
    hourlyRateCents: number | null;
    location: { lat: number; lng: number };
  }[];
  selectedSlug?: string;
  onSelect?: (slug: string) => void;
  height?: number | string;
  padding?: MapPadding;
  fitTrigger?: number;
  controlsPosition?: "top-right" | "bottom-right";
  ariaLabel?: string;
  onUnavailable?: () => void;
  centerOnSelection?: boolean;
}

const BRISBANE_CENTER: [number, number] = [153.005, -27.461];
const DEFAULT_PADDING: MapPadding = { top: 56, bottom: 56, left: 56, right: 56 };

const rawToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() || "";
const token = rawToken.startsWith("pk.") ? rawToken : "";
export const mapConfigured = !!token;

// Preserve measured overlays, even when a full mobile sheet covers more than half the map.
function cameraPadding(p: MapPadding, el: HTMLElement): MapPadding {
  const x = Math.min(1, (el.clientWidth - 1) / Math.max(1, p.left + p.right));
  const y = Math.min(1, (el.clientHeight - 1) / Math.max(1, p.top + p.bottom));
  return {
    top: Math.floor(p.top * y),
    bottom: Math.floor(p.bottom * y),
    left: Math.floor(p.left * x),
    right: Math.floor(p.right * x),
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function TradieMapbox({
  tradies,
  selectedSlug,
  onSelect,
  height = 420,
  padding = DEFAULT_PADDING,
  fitTrigger = 0,
  controlsPosition = "top-right",
  onUnavailable,
  centerOnSelection = true,
  ariaLabel = "Interactive Mapbox map of local tradies",
}: TradieMapboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<
    Map<string, { marker: mapboxgl.Marker; wrapper: HTMLDivElement; btn: HTMLElement }>
  >(new Map());
  const onSelectRef = useRef(onSelect);
  const interactive = !!onSelect;
  const paddingRef = useRef(padding);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    paddingRef.current = padding;
  }, [padding]);

  const [mapError, setMapError] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  useEffect(() => {
    if (mapError || !token) onUnavailable?.();
  }, [mapError, onUnavailable]);

  // Initialize Mapbox GL once (only when a valid public pk.* token is present).
  useEffect(() => {
    const container = containerRef.current;
    const markers = markersRef.current;
    if (!container || mapRef.current || !token || mapError) return;

    mapboxgl.accessToken = token;
    const first = tradies[0];
    const center: [number, number] =
      first && Number.isFinite(first.location.lng) && Number.isFinite(first.location.lat)
        ? [first.location.lng, first.location.lat]
        : BRISBANE_CENTER;

    let map: mapboxgl.Map;
    try {
      map = new mapboxgl.Map({
        container,
        style: "mapbox://styles/mapbox/streets-v12",
        center,
        zoom: tradies.length === 1 ? 13.5 : 12.2,
      });
    } catch {
      queueMicrotask(() => setMapError("Mapbox WebGL could not initialize in this browser."));
      return;
    }

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), controlsPosition);
    map.getCanvas().setAttribute("aria-label", ariaLabel);
    map.on("load", () => {
      setMapLoaded(true);
    });
    map.on("error", () => {
      setMapError(
        "Mapbox tiles could not load. Check NEXT_PUBLIC_MAPBOX_TOKEN (must be a public pk.* token).",
      );
    });

    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      if (container.clientWidth > 0 && container.clientHeight > 0) {
        map.resize();
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      markers.forEach(({ marker }) => marker.remove());
      markers.clear();
      map.remove();
      mapRef.current = null;
      setMapLoaded(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapError, controlsPosition]);

  // Apply dynamic camera padding smoothly when floating overlays open/close.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !mapLoaded || !container || container.clientWidth === 0 || container.clientHeight === 0)
      return;

    const safePadding = cameraPadding(paddingRef.current, container);

    map.easeTo({
      padding: safePadding,
      duration: prefersReducedMotion() ? 0 : 280,
    });
  }, [padding.top, padding.bottom, padding.left, padding.right, mapLoaded]);

  // Sync markers whenever filtered tradies list changes or fitTrigger increments.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !mapLoaded) return;

    markersRef.current.forEach(({ marker }) => marker.remove());
    markersRef.current.clear();

    const bounds = new mapboxgl.LngLatBounds();

    tradies.forEach((tradie) => {
      if (!Number.isFinite(tradie.location.lng) || !Number.isFinite(tradie.location.lat)) return;
      // Outer wrapper is owned exclusively by Mapbox GL's per-frame `transform: translate(...)`.
      // Never apply CSS transform transitions or scale() on it, or pins will lag behind pan/zoom.
      const wrapper = document.createElement("div");

      const btn = document.createElement(interactive ? "button" : "span");
      if (interactive) btn.setAttribute("type", "button");
      btn.textContent = rateLabel(tradie.hourlyRateCents);
      if (interactive)
        btn.setAttribute(
          "aria-label",
          `Select ${tradie.businessName} in ${tradie.suburb}, ${rateLabel(tradie.hourlyRateCents)}`,
        );
      btn.style.minHeight = "44px";
      btn.style.padding = "6px 14px";
      btn.style.borderRadius = "9999px";
      btn.style.fontSize = "13px";
      btn.style.fontWeight = "700";
      btn.style.fontVariantNumeric = "tabular-nums";
      if (interactive) btn.style.cursor = "pointer";
      btn.style.boxShadow = "0 4px 14px rgba(8, 46, 35, 0.24)";
      btn.style.border = "1.5px solid #DCE5DE";
      btn.style.display = "inline-flex";
      btn.style.alignItems = "center";
      btn.style.justifyContent = "center";
      btn.style.whiteSpace = "nowrap";
      btn.style.transition = prefersReducedMotion()
        ? "none"
        : "transform 160ms ease, background-color 160ms ease";

      if (interactive)
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectRef.current?.(tradie.slug);
        });

      wrapper.appendChild(btn);

      const marker = new mapboxgl.Marker({ element: wrapper, anchor: "center" })
        .setLngLat([tradie.location.lng, tradie.location.lat])
        .addTo(map);

      // Mapbox assigns role="img", which hides the nested button from assistive technology.
      if (interactive) {
        wrapper.removeAttribute("role");
        wrapper.removeAttribute("aria-label");
      } else {
        wrapper.setAttribute("aria-label", `${tradie.businessName}, ${tradie.suburb}`);
      }
      markersRef.current.set(tradie.slug, { marker, wrapper, btn });
      bounds.extend([tradie.location.lng, tradie.location.lat]);
    });

    if (container && container.clientWidth > 0 && container.clientHeight > 0) {
      const safePadding = cameraPadding(paddingRef.current, container);

      if (tradies.length > 1 && !bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: safePadding,
          maxZoom: 13.6,
          duration: prefersReducedMotion() ? 0 : 450,
        });
      } else if (tradies.length === 1) {
        map.easeTo({
          center: [tradies[0].location.lng, tradies[0].location.lat],
          zoom: 13.5,
          padding: safePadding,
          duration: prefersReducedMotion() ? 0 : 450,
        });
      }
    }
  }, [tradies, mapLoaded, fitTrigger, interactive]);

  // Highlight active marker & pan smoothly if off-screen.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    markersRef.current.forEach(({ wrapper, btn }, slug) => {
      const active = slug === selectedSlug;
      if (interactive) btn.setAttribute("aria-pressed", String(active));
      btn.style.backgroundColor = active ? "#104B38" : "#FFFFFF";
      btn.style.color = active ? "#FFCB4B" : "#104B38";
      btn.style.borderColor = active ? "#082E23" : "#DCE5DE";
      wrapper.style.zIndex = active ? "20" : "10";
      btn.style.transform = active ? "scale(1.08)" : "scale(1)";
    });

    if (
      centerOnSelection &&
      map &&
      mapLoaded &&
      selectedSlug &&
      container &&
      container.clientWidth > 0 &&
      container.clientHeight > 0
    ) {
      const selected = tradies.find((t) => t.slug === selectedSlug);
      if (selected && Number.isFinite(selected.location.lng) && Number.isFinite(selected.location.lat)) {
        const lngLat: [number, number] = [selected.location.lng, selected.location.lat];
        const safePadding = cameraPadding(paddingRef.current, container);
        map.easeTo({
          center: lngLat,
          padding: safePadding,
          duration: prefersReducedMotion() ? 0 : 420,
        });
      }
    }
  }, [selectedSlug, tradies, mapLoaded, interactive, centerOnSelection, fitTrigger]);

  if (!token || mapError) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center gap-3 bg-soft-sage px-6 text-center"
        role="status"
      >
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-elevated text-forest-green shadow-sm">
          <StitchIcon name="map-pin" size={24} />
        </div>
        <p className="font-title text-[17px] font-bold text-forest-green">Map unavailable</p>
        <p className="max-w-sm text-[13px] text-muted-green">
          Service areas are still available in the profile details.
        </p>
      </div>
    );
  }

  return <div ref={containerRef} style={{ height, width: "100%" }} className="relative bg-soft-sage" />;
}
