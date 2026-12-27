import type { Metadata } from "next";
import { ErrorPanel } from "@/components/error-panel";

export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="error-page">
      <ErrorPanel
        title="Page not found"
        text="This address does not match a page. It may have moved, or the link may be incomplete."
        expression="searching"
      />
    </main>
  );
}
