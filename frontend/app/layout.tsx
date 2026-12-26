import type { Metadata, Viewport } from "next";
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
export const viewport: Viewport = {themeColor:"#101010", colorScheme:"dark"};
export const metadata: Metadata = {
  icons: { icon: [{url:"/brand/favicon-mark-48.png",sizes:"48x48",type:"image/png"}], apple:{url:"/brand/apple-touch-mark.png",sizes:"180x180"} },
  title: "fennvox | Frontline incident copilot",
  description:
    "Multilingual voice-to-action incident copilot with evidence, explicit confirmation, and shift handover.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
