import type { SVGProps } from "react";

export type StitchIconName =
  | "arrow-right"
  | "arrow-left"
  | "chevron-down"
  | "menu"
  | "close"
  | "check"
  | "check-circle"
  | "verified"
  | "shield"
  | "calendar"
  | "clock"
  | "car"
  | "receipt"
  | "invoice"
  | "licence"
  | "microphone"
  | "contactless"
  | "card"
  | "link"
  | "scanner"
  | "laptop"
  | "dashboard"
  | "users"
  | "globe"
  | "sync"
  | "sms"
  | "phone"
  | "search"
  | "map-pin"
  | "star"
  | "sparkles"
  | "sliders"
  | "wrench"
  | "bolt"
  | "hammer"
  | "leaf"
  | "navigation"
  | "info"
  | "lock"
  | "upload"
  | "plus"
  | "list"
  | "map";

interface StitchIconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: StitchIconName;
  size?: number;
}

export function StitchIcon({
  name,
  size = 20,
  className = "",
  ...rest
}: StitchIconProps) {
  const base = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: `shrink-0 ${className}`,
    ...rest,
  };

  switch (name) {
    case "arrow-right":
      return <svg {...base}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>;
    case "arrow-left":
      return <svg {...base}><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></svg>;
    case "chevron-down":
      return <svg {...base}><path d="m6 9 6 6 6-6" /></svg>;
    case "menu":
      return <svg {...base}><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></svg>;
    case "close":
      return <svg {...base}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>;
    case "check":
      return <svg {...base}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
    case "check-circle":
      return <svg {...base}><circle cx="12" cy="12" r="9.5" /><path d="m8.5 12.2 2.4 2.4 4.8-5" /></svg>;
    case "verified":
      return <svg {...base}><path d="M12 2.5 14.8 4.4l3.4-.3 1.1 3.2 2.6 2.1-.9 3.3.9 3.3-2.6 2.1-1.1 3.2-3.4-.3L12 21.5l-2.8-1.9-3.4.3-1.1-3.2-2.6-2.1.9-3.3-.9-3.3 2.6-2.1 1.1-3.2 3.4.3L12 2.5Z" /><path d="m9 12.2 2 2 4.2-4.4" /></svg>;
    case "shield":
      return <svg {...base}><path d="M12 3 4.5 6v6c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9.2 12 2 2 3.8-4" /></svg>;
    case "calendar":
      return <svg {...base}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>;
    case "clock":
      return <svg {...base}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>;
    case "car":
      return <svg {...base}><path d="M4 14.5 6 8.5A2 2 0 0 1 7.9 7h8.2a2 2 0 0 1 1.9 1.5l2 6" /><rect x="3" y="13.5" width="18" height="5" rx="1.5" /><circle cx="7.5" cy="18.5" r="1.5" /><circle cx="16.5" cy="18.5" r="1.5" /></svg>;
    case "invoice":
      return <svg {...base}><path d="M14 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8l-6-6ZM14 2v6h6M8 12h8M8 16h6" /></svg>;
    case "licence":
      return <svg {...base}><rect x="2" y="4" width="20" height="16" rx="2" /><circle cx="8" cy="10" r="2" /><path d="M5 16c0-3 6-3 6 0m3-6h5m-5 4h3" /></svg>;
    case "microphone":
      return <svg {...base}><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8" /></svg>;
    case "receipt":
      return <svg {...base}><path d="M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.6V3Z" /><path d="M9 8h6M9 12h6M9 16h3.5" /></svg>;
    case "contactless":
      return <svg {...base}><path d="M8.5 15.5a5 5 0 0 0 0-7" /><path d="M11.8 17.8a8.5 8.5 0 0 0 0-11.6" /><path d="M15.2 20a12 12 0 0 0 0-16" /></svg>;
    case "card":
      return <svg {...base}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></svg>;
    case "link":
      return <svg {...base}><path d="M10 13a4.5 4.5 0 0 0 6.4 0l2.4-2.4a4.5 4.5 0 0 0-6.4-6.4L11 5.6" /><path d="M14 11a4.5 4.5 0 0 0-6.4 0l-2.4 2.4a4.5 4.5 0 0 0 6.4 6.4L13 18.4" /></svg>;
    case "scanner":
      return <svg {...base}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" /><path d="M4 12h16" /></svg>;
    case "laptop":
      return <svg {...base}><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2 19h20" /></svg>;
    case "dashboard":
      return <svg {...base}><rect x="3.5" y="3.5" width="7" height="8" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.5" /></svg>;
    case "users":
      return <svg {...base}><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="16.5" cy="9.5" r="2.2" /><path d="M16 14.5a4.5 4.5 0 0 1 4.5 4.5" /></svg>;
    case "globe":
      return <svg {...base}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" /></svg>;
    case "sync":
      return <svg {...base}><path d="M20 11a8 8 0 0 0-14-4.5L4 8.5" /><path d="M4 4v4.5h4.5" /><path d="M4 13a8 8 0 0 0 14 4.5l2-2" /><path d="M20 20v-4.5h-4.5" /></svg>;
    case "sms":
      return <svg {...base}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8A2.5 2.5 0 0 1 17.5 17H9l-5 3.5V6.5Z" /><path d="M8.5 9.5h7M8.5 13h4.5" /></svg>;
    case "phone":
      return <svg {...base}><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 5.7 2 2 0 0 1 6.5 3.5Z" /></svg>;
    case "search":
      return <svg {...base}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>;
    case "map-pin":
      return <svg {...base}><path d="M12 21s7-5.8 7-11.2a7 7 0 1 0-14 0C5 15.2 12 21 12 21Z" /><circle cx="12" cy="9.8" r="2.5" /></svg>;
    case "star":
      return <svg {...base} fill="currentColor" stroke="none"><path d="m12 2.8 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.1 6.4 20l1.1-6.2L3 9.4l6.2-.9L12 2.8Z" /></svg>;
    case "sparkles":
      return <svg {...base}><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>;
    case "sliders":
      return <svg {...base}><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="10" cy="17" r="2" fill="currentColor" /></svg>;
    case "wrench":
      return <svg {...base}><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.3 5.3a2 2 0 1 0 2.8 2.8l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.2 2.2-2.8-2.8 2.2-2.2Z" /></svg>;
    case "bolt":
      return <svg {...base}><path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12L13 2Z" /></svg>;
    case "hammer":
      return <svg {...base}><path d="m15 12-9.5 9.5a1.8 1.8 0 0 1-2.5-2.5L12.5 9.5" /><path d="m14 5 5 5-2 2-5-5 2-2Z" /><path d="m11 8-2-2 2.5-2.5a3.5 3.5 0 0 1 5 0L18 5" /></svg>;
    case "leaf":
      return <svg {...base}><path d="M5 19c8 0 14-5.5 14-14-8.5 0-14 6-14 14Z" /><path d="M5 19c2.5-3 6-5.5 10-7.5" /></svg>;
    case "navigation":
      return <svg {...base}><path d="M3 11.5 21 3l-8.5 18-2.2-7.3L3 11.5Z" /></svg>;
    case "info":
      return <svg {...base}><circle cx="12" cy="12" r="9" /><path d="M12 10.5v5.5M12 7.5h.01" /></svg>;
    case "lock":
      return <svg {...base}><rect x="4.5" y="11" width="15" height="9.5" rx="2" /><path d="M8 11V7.5a4 4 0 0 1 8 0V11" /></svg>;
    case "upload":
      return <svg {...base}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2" /></svg>;
    case "plus":
      return <svg {...base}><path d="M12 5v14M5 12h14" /></svg>;
    case "list":
      return <svg {...base}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>;
    case "map":
      return <svg {...base}><path d="m3 6.5 6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5V6.5Z" /><path d="M9 4v13.5M15 6.5V20" /></svg>;
  }
}
