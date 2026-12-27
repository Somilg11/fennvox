import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { FloorShell } from "@/components/floor-theme";
import { TicketBoard } from "@/components/ticket-board";
import { THEME_COOKIE, themeFrom } from "@/lib/floor-theme";

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };
export const metadata: Metadata = {
  title: "Ticket board",
  description: "Every open machine problem, and what has been fixed.",
  // Public for the factory, but not something to find through a search engine.
  robots: { index: false, follow: false },
};
export default async function BoardPage({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  return (
    <FloorShell initial={themeFrom((await cookies()).get(THEME_COOKIE)?.value)}>
      <TicketBoard company={company} />
    </FloorShell>
  );
}
