import type { Metadata } from "next";
import "./globals.css";
import "./experience.css";
import "./dashboard.css";
import "./operations.css";
import "./landing.css";
import "./density.css";
export const metadata: Metadata = {
  title: "fennvox | Voice operations",
  description:
    "A local voice engine for field-service operations. Synthetic warehouse demo.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
