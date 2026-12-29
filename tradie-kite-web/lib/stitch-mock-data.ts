export interface DemoTradie {
  slug: string;
  businessName: string;
  ownerName: string;
  initials: string;
  trade: "Plumbing" | "Electrical" | "Carpentry" | "Landscaping" | "Air conditioning" | "Building";
  suburb: string;
  state: "QLD" | "NSW" | "VIC";
  distanceKm: number;
  rating: number;
  reviewCount: number;
  licenceLabel: string;
  abn: string;
  insuranceLimit: string;
  calloutFeeCents: number;
  hourlyRateCents: number;
  responseTime: string;
  nextSlot: string;
  availableToday: boolean;
  emergencyReady: boolean;
  bio: string;
  photo: string;
  coords: { x: number; y: number };
  location: { lat: number; lng: number };
  highlights: string[];
  services: Array<{ name: string; estimate: string; duration: string }>;
  slots: Array<{ day: string; date: string; times: string[] }>;
  reviews: Array<{ author: string; suburb: string; rating: number; date: string; comment: string; job: string }>;
}

export const DEMO_TRADIES: DemoTradie[] = [
  {
    slug: "daves-plumbing-co",
    businessName: "Dave's Plumbing Co.",
    ownerName: "Dave Nguyen",
    initials: "DN",
    trade: "Plumbing",
    suburb: "Paddington",
    state: "QLD",
    distanceKm: 1.8,
    rating: 4.9,
    reviewCount: 128,
    licenceLabel: "QBCC #1528410",
    abn: "48 192 840 311",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 0,
    hourlyRateCents: 9500,
    responseTime: "~12 mins",
    nextSlot: "Today, 1:30 pm",
    availableToday: true,
    emergencyReady: true,
    bio: "Licensed Brisbane plumber and gas fitter with 14 years on the tools. Upfront GST-inclusive quotes, live arrival ETA texts, and clean job sites every visit.",
    photo: "/images/stitch/trade_plumbing.jpg",
    coords: { x: 46, y: 42 },
    location: { lat: -27.4596, lng: 152.9998 },
    highlights: ["$0 call-out fee", "QBCC verified", "Same-day hot water & taps"],
    services: [
      { name: "Kitchen mixer tap replacement", estimate: "$280 – $485", duration: "1.5 hrs" },
      { name: "Blocked drain high-pressure jetting", estimate: "$220 – $390", duration: "1 hr" },
      { name: "Hot water system diagnosis & valve swap", estimate: "$310 – $540", duration: "1.5 hrs" },
      { name: "Toilet cistern repair & reseal", estimate: "$185 – $290", duration: "1 hr" },
    ],
    slots: [
      { day: "Today", date: "21 Dec", times: ["1:30 pm", "3:30 pm", "5:00 pm"] },
      { day: "Tomorrow", date: "22 Dec", times: ["8:00 am", "10:30 am", "2:00 pm"] },
      { day: "Wed", date: "23 Dec", times: ["8:30 am", "11:00 am", "1:30 pm", "4:00 pm"] },
    ],
    reviews: [
      {
        author: "Sarah Mitchell",
        suburb: "Paddington",
        rating: 5,
        date: "19 Dec 2026",
        job: "Kitchen tap replacement",
        comment: "Texted his live ETA 15 minutes out, swapped the brass mixer cleanly, and sent the GST invoice on the spot.",
      },
      {
        author: "Mark Henderson",
        suburb: "Red Hill",
        rating: 5,
        date: "11 Dec 2026",
        job: "Hot water tempering valve",
        comment: "No surprise call-out fees. Quoted upfront before touching a spanner and left the laundry spotless.",
      },
      {
        author: "Priya Nair",
        suburb: "Bardon",
        rating: 5,
        date: "2 Dec 2026",
        job: "Blocked stormwater drain",
        comment: "Cleared the tree roots in under an hour and showed camera photos on his phone.",
      },
    ],
  },
  {
    slug: "harbour-spark-electrical",
    businessName: "Harbour Spark Electrical",
    ownerName: "Liam Callaghan",
    initials: "LC",
    trade: "Electrical",
    suburb: "New Farm",
    state: "QLD",
    distanceKm: 3.1,
    rating: 4.9,
    reviewCount: 94,
    licenceLabel: "QLD Elec #88412",
    abn: "71 604 221 908",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 6500,
    hourlyRateCents: 10500,
    responseTime: "~18 mins",
    nextSlot: "Today, 3:00 pm",
    availableToday: true,
    emergencyReady: true,
    bio: "Switchboard upgrades, RCD safety checks, ceiling fans, and EV charger installations across inner Brisbane. Certificates of testing issued the same day.",
    photo: "/images/stitch/trade_electrical.jpg",
    coords: { x: 64, y: 36 },
    location: { lat: -27.4664, lng: 153.0488 },
    highlights: ["Safety certificate same day", "EV charger specialist", "Fixed-price quotes"],
    services: [
      { name: "Switchboard safety switch (RCBO) upgrade", estimate: "$790 – $1,250", duration: "3 hrs" },
      { name: "Ceiling fan supply & install", estimate: "$240 – $360", duration: "1.5 hrs" },
      { name: "Powerpoint & USB-C GPO upgrade", estimate: "$160 – $240", duration: "1 hr" },
      { name: "Home EV wallbox installation", estimate: "$1,150 – $1,650", duration: "4 hrs" },
    ],
    slots: [
      { day: "Today", date: "21 Dec", times: ["3:00 pm", "4:30 pm"] },
      { day: "Tomorrow", date: "22 Dec", times: ["7:30 am", "10:00 am", "1:30 pm"] },
      { day: "Wed", date: "23 Dec", times: ["8:00 am", "12:30 pm", "3:00 pm"] },
    ],
    reviews: [
      {
        author: "Tom Gallagher",
        suburb: "New Farm",
        rating: 5,
        date: "16 Dec 2026",
        job: "Switchboard upgrade",
        comment: "Super tidy wiring, labelled every circuit clearly, and emailed the electrical safety cert before leaving.",
      },
      {
        author: "Chloe Chen",
        suburb: "Teneriffe",
        rating: 5,
        date: "5 Dec 2026",
        job: "3 ceiling fans installed",
        comment: "On time to the minute and cleaned up every speck of plaster dust.",
      },
    ],
  },
  {
    slug: "spotted-gum-carpentry",
    businessName: "Spotted Gum Carpentry",
    ownerName: "Ben Morrison",
    initials: "BM",
    trade: "Carpentry",
    suburb: "Bardon",
    state: "QLD",
    distanceKm: 2.6,
    rating: 4.8,
    reviewCount: 73,
    licenceLabel: "QBCC #1390744",
    abn: "33 518 779 420",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 0,
    hourlyRateCents: 9800,
    responseTime: "~25 mins",
    nextSlot: "Tomorrow, 8:00 am",
    availableToday: false,
    emergencyReady: false,
    bio: "Queenslander decks, hardwood stairs, custom door hanging, and pergola restorations. Timber sourced sustainably from local Queensland mills.",
    photo: "/images/stitch/trade_carpentry.jpg",
    coords: { x: 28, y: 54 },
    location: { lat: -27.4622, lng: 152.9765 },
    highlights: ["Queenslander specialist", "Itemised timber quotes", "5-year workmanship"],
    services: [
      { name: "Timber deck board repair & re-oil", estimate: "$450 – $980", duration: "4 hrs" },
      { name: "Solid core internal door hang & latch", estimate: "$220 – $340", duration: "1.5 hrs" },
      { name: "External handrail & stair tread fix", estimate: "$360 – $680", duration: "2.5 hrs" },
    ],
    slots: [
      { day: "Tomorrow", date: "22 Dec", times: ["8:00 am", "1:00 pm"] },
      { day: "Wed", date: "23 Dec", times: ["8:00 am", "11:30 am", "2:30 pm"] },
      { day: "Thu", date: "24 Dec", times: ["8:00 am", "10:30 am"] },
    ],
    reviews: [
      {
        author: "Hannah Reid",
        suburb: "Bardon",
        rating: 5,
        date: "14 Dec 2026",
        job: "Back deck stairs",
        comment: "Matched the spotted gum grain seamlessly. Quote and invoice matched to the dollar.",
      },
    ],
  },
  {
    slug: "sunstone-landscapes",
    businessName: "Sunstone Outdoor & Turf",
    ownerName: "Jesse Kowalski",
    initials: "JK",
    trade: "Landscaping",
    suburb: "Ashgrove",
    state: "QLD",
    distanceKm: 4.2,
    rating: 4.9,
    reviewCount: 61,
    licenceLabel: "QBCC #1604922",
    abn: "62 901 334 115",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 0,
    hourlyRateCents: 9000,
    responseTime: "~30 mins",
    nextSlot: "Today, 2:30 pm",
    availableToday: true,
    emergencyReady: false,
    bio: "Sandstone edging, retaining walls, turf preparation, and backyard drainage built to handle Queensland summer storms.",
    photo: "/images/stitch/trade_landscaping.jpg",
    coords: { x: 35, y: 24 },
    location: { lat: -27.4442, lng: 152.9906 },
    highlights: ["Storm drainage pros", "Free on-site measure", "Clean green-waste removal"],
    services: [
      { name: "Sandstone garden edging & mulch", estimate: "$520 – $1,100", duration: "4 hrs" },
      { name: "Backyard ag-pipe drainage fix", estimate: "$680 – $1,350", duration: "5 hrs" },
      { name: "Sir Walter turf lay (up to 40m²)", estimate: "$850 – $1,400", duration: "5 hrs" },
    ],
    slots: [
      { day: "Today", date: "21 Dec", times: ["2:30 pm"] },
      { day: "Tomorrow", date: "22 Dec", times: ["7:30 am", "11:00 am"] },
      { day: "Wed", date: "23 Dec", times: ["7:30 am", "1:00 pm"] },
    ],
    reviews: [
      {
        author: "Daniel Brooks",
        suburb: "Ashgrove",
        rating: 5,
        date: "8 Dec 2026",
        job: "Sandstone edging & drainage",
        comment: "No more pooling water after heavy rain. Fast, friendly crew.",
      },
    ],
  },
  {
    slug: "red-hill-plumbing-gas",
    businessName: "Red Hill Plumbing & Gas",
    ownerName: "Samira Patel",
    initials: "SP",
    trade: "Plumbing",
    suburb: "Red Hill",
    state: "QLD",
    distanceKm: 2.3,
    rating: 4.8,
    reviewCount: 86,
    licenceLabel: "QBCC #1477219",
    abn: "59 382 104 762",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 5500,
    hourlyRateCents: 9200,
    responseTime: "~15 mins",
    nextSlot: "Today, 4:00 pm",
    availableToday: true,
    emergencyReady: true,
    bio: "Family-owned inner-north plumbing & gas service specialising in leak detection, gas cooktops, and bathroom tapware upgrades.",
    photo: "/images/stitch/trade_plumbing.jpg",
    coords: { x: 56, y: 58 },
    location: { lat: -27.4525, lng: 153.0046 },
    highlights: ["Gas compliance certs", "Acoustic leak detection", "Direct card payment"],
    services: [
      { name: "Kitchen mixer tap & braided hoses", estimate: "$265 – $440", duration: "1.2 hrs" },
      { name: "Gas cooktop install & compliance cert", estimate: "$290 – $420", duration: "1.5 hrs" },
      { name: "Hidden water leak detection", estimate: "$250 – $380", duration: "1 hr" },
    ],
    slots: [
      { day: "Today", date: "21 Dec", times: ["4:00 pm", "5:30 pm"] },
      { day: "Tomorrow", date: "22 Dec", times: ["8:30 am", "11:00 am", "3:00 pm"] },
      { day: "Wed", date: "23 Dec", times: ["9:00 am", "1:00 pm"] },
    ],
    reviews: [
      {
        author: "Claire Sutton",
        suburb: "Kelvin Grove",
        rating: 5,
        date: "17 Dec 2026",
        job: "Gas cooktop installation",
        comment: "Prompt, clear quote, and compliance certificate sent straight to my inbox.",
      },
    ],
  },
  {
    slug: "west-end-cool-air",
    businessName: "West End Cool Air & Plumbing",
    ownerName: "Toby Jenkins",
    initials: "TJ",
    trade: "Air conditioning",
    suburb: "West End",
    state: "QLD",
    distanceKm: 3.7,
    rating: 4.7,
    reviewCount: 52,
    licenceLabel: "ARCtick #L128894",
    abn: "84 119 456 203",
    insuranceLimit: "$20M Public Liability",
    calloutFeeCents: 0,
    hourlyRateCents: 11000,
    responseTime: "~20 mins",
    nextSlot: "Tomorrow, 9:00 am",
    availableToday: false,
    emergencyReady: true,
    bio: "Split-system air con servicing, deep hydro-cleans, and ducted zone troubleshooting across Brisbane.",
    photo: "/images/stitch/trade_electrical.jpg",
    coords: { x: 48, y: 74 },
    location: { lat: -27.4809, lng: 153.0068 },
    highlights: ["ARCtick licensed", "Deep hydro-clean", "$0 call-out fee"],
    services: [
      { name: "Split system deep hydro-clean", estimate: "$180 – $240", duration: "1 hr" },
      { name: "Air con fault & regas check", estimate: "$220 – $380", duration: "1.5 hrs" },
    ],
    slots: [
      { day: "Tomorrow", date: "22 Dec", times: ["9:00 am", "1:30 pm"] },
      { day: "Wed", date: "23 Dec", times: ["8:30 am", "12:00 pm", "3:30 pm"] },
    ],
    reviews: [
      {
        author: "Alex Tran",
        suburb: "West End",
        rating: 5,
        date: "10 Dec 2026",
        job: "Split system hydro-clean",
        comment: "Air con runs twice as quiet now and no mess on the floorboards.",
      },
    ],
  },
];

export function formatAud(cents: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function findDemoTradie(slug?: string | null): DemoTradie {
  if (!slug) return DEMO_TRADIES[0];
  return DEMO_TRADIES.find((t) => t.slug === slug) ?? DEMO_TRADIES[0];
}
