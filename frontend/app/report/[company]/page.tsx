import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { FloorShell } from "@/components/floor-theme";
import { WorkerCall } from "@/components/worker-call";
import { THEME_COOKIE, themeFrom } from "@/lib/floor-theme";

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };
export const metadata: Metadata = {
  title: "Report a problem",
  description: "Press one button and say which machine is broken, in English, Hindi or Hinglish.",
  // Public for the factory, but not something to find through a search engine.
  robots: { index: false, follow: false },
};
export default async function ReportPage({ params }: { params: Promise<{ company: string }> }) {
  return (
    <FloorShell initial={themeFrom((await cookies()).get(THEME_COOKIE)?.value)}>
      <WorkerCall company={(await params).company} />
    </FloorShell>
  );
}
