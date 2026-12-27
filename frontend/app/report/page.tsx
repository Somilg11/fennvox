import type { Metadata, Viewport } from "next";
import { FindCompany } from "@/components/find-company";

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "light" };
export const metadata: Metadata = {
  title: "Report a problem",
  robots: { index: false, follow: false },
};
export default function ReportPage() {
  return <FindCompany />;
}
