export const tradeLabels = {
  PLUMBER: "Plumbing",
  ELECTRICIAN: "Electrical",
  CARPENTER: "Carpentry",
  HVAC: "Air conditioning",
  PAINTER: "Painting",
  TILER: "Tiling",
  ROOFER: "Roofing",
  OTHER: "General trade",
} as const;

export const tradeCodes = Object.keys(tradeLabels) as Array<keyof typeof tradeLabels>;

export function tradeCode(value: string) {
  return tradeCodes.find((code) => code === value || tradeLabels[code] === value);
}

export function directoryHref(code: keyof typeof tradeLabels) {
  return `/find?trade=${code}`;
}

export interface PublicTradie {
  slug: string;
  businessName: string | null;
  firstName: string;
  lastName: string;
  tradeType: keyof typeof tradeLabels;
  tradeSpecialties: string[] | null;
  serviceSuburbs: string[] | null;
  location: { lat: number; lng: number } | null;
  distanceKm?: number | null;
  avgRating: number;
  totalReviews: number;
  licenceVerified: boolean;
  insuranceVerified: boolean;
  hourlyRateCents: number | null;
  calloutFeeCents: number | null;
  availableNow: boolean;
  emergencyCallouts: boolean;
  bio: string | null;
  avatarUrl: string | null;
}

export interface DirectoryPage {
  items: PublicTradie[];
  total: number;
  hasMore: boolean;
  limit: number;
  offset: number;
}

export function rateLabel(cents: number | null) {
  return cents === null ? "Quote on request" : `${money(cents)}/hr`;
}

export function money(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(cents / 100);
}

export function displayTradie(t: PublicTradie) {
  let photo: string | null = null;
  if (t.avatarUrl && URL.canParse(t.avatarUrl)) {
    const avatar = new URL(t.avatarUrl);
    if (
      avatar.protocol === "https:" &&
      avatar.hostname === "lh3.googleusercontent.com" &&
      !avatar.port &&
      !avatar.username &&
      !avatar.password
    )
      photo = avatar.href;
  }
  return {
    ...t,
    businessName: t.businessName || `${t.firstName} ${t.lastName}`,
    suburb: t.serviceSuburbs?.join(", ") || "Service area on request",
    trade: tradeLabels[t.tradeType],
    photo,
    ratingLabel: t.totalReviews ? `${t.avgRating.toFixed(1)} (${t.totalReviews})` : "No reviews yet",
    licenceLabel: t.licenceVerified ? "Licence verified" : "",
  };
}

export interface PublicProfile extends PublicTradie {
  id: string;
  acceptsRequests: boolean;
  hourlyRatePublic: boolean;
  reviews: { rating: number; comment: string; createdAt: string }[];
}
