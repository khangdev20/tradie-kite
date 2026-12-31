import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { Providers } from "@/components/Providers";
import { IconSprite } from "@/components/icons";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

function resolveMetadataBase(): URL {
  const raw = process.env.WEB_APP_URL ?? process.env.NEXT_PUBLIC_WEB_URL
  if (raw) {
    try {
      const parsed = new URL(raw)
      const isProd = process.env.NODE_ENV === "production"
      const badHost =
        parsed.hostname === "localhost"
        || parsed.hostname.startsWith("127.")
        || parsed.hostname === "::1"
        || parsed.hostname === "[::1]"
        || parsed.hostname.endsWith(".run.app")
        || parsed.hostname === "tradiemate.com.au"
        || parsed.hostname.endsWith(".tradiemate.com.au")
      if (!isProd || (parsed.protocol === "https:" && !badHost)) {
        return new URL(parsed.origin)
      }
    } catch {
      // fall through to safe default
    }
  }
  return new URL(process.env.NODE_ENV === "production" ? "https://tradiekite.com.au" : "http://localhost:3001")
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "TradieKite — Less admin. More life.",
  description:
    "Manage jobs, send GST invoices, and get paid from your phone — or find verified local Australian tradies with upfront availability.",
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "TradieKite — Less admin. More life.",
    description:
      "Manage jobs, send GST invoices, and get paid from your phone. Built for Australian tradies.",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "TradieKite",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TradieKite — Less admin. More life.",
    description:
      "Manage jobs, send GST invoices, and get paid from your phone. Built for Australian tradies.",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#104B38",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU" className={`${inter.variable} ${manrope.variable} scroll-smooth antialiased`}>
      <body className="min-h-screen bg-warm-ivory text-ink font-body selection:bg-kite-gold selection:text-forest-green">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-xl focus:bg-forest-green focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-warm-ivory focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-kite-gold"
        >
          Skip to main content
        </a>
        <IconSprite />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
