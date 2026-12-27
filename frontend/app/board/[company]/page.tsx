import type { Metadata, Viewport } from "next";
import { FloorHeader } from "@/components/floor-header";
import { TicketBoard } from "@/components/ticket-board";

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "light" };
export const metadata: Metadata = {
  title: "Ticket board",
  description: "Every open machine problem, and what has been fixed.",
  // Public for the factory, but not something to find through a search engine.
  robots: { index: false, follow: false },
};
export default async function BoardPage({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  return (
    <div className="floor">
      <FloorHeader link={{ href: `/report/${company}`, label: "Report a problem" }} />
      <main className="board-page">
        <TicketBoard company={company} />
      </main>
    </div>
  );
}
