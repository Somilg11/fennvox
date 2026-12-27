import type { Metadata, Viewport } from "next";
import { TicketBoard } from "@/components/ticket-board";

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
    <div className="floor">
      <TicketBoard company={company} />
    </div>
  );
}
