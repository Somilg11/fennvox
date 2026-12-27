import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";
import "./experience.css";
import "./dashboard.css";
import "./operations.css";
import "./landing.css";
import "./density.css";
import "./incident-overview.css";
import "./session-history.css";
import "./agent-assets.css";
import "./monochrome.css";
import "./landing-light.css";
import "./landing-preview.css";
import "./landing-comic.css";
import "./landing-responsive.css";
import "./landing-metrics.css";
import "./landing-editorial-art.css";
import "./landing-hero.css";
import "./landing-story.css";
import "./landing-refresh.css";
import "./floor.css";
import "./floor-light.css";
import "./analytics.css";
import "./error-states.css";
import "./motion.css";
import "./responsive.css";
const display = localFont({
  src: "./fonts/big-shoulders-latin.woff2",
  weight: "700 900",
  variable: "--font-display",
  display: "swap",
});
export const viewport: Viewport = {
  themeColor: "#101010",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  // Lets the layout use safe-area insets on phones with a notch or home indicator.
  viewportFit: "cover",
};
export const metadata: Metadata = {
  metadataBase: SITE_URL,
  applicationName: SITE_NAME,
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  icons: {
    icon: [{ url: "/brand/favicon-mark-48.png", sizes: "48x48", type: "image/png" }],
    apple: { url: "/brand/apple-touch-mark.png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  // iOS otherwise turns ticket and asset numbers into call links.
  formatDetection: { telephone: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
