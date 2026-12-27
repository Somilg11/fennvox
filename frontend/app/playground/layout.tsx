import type { Metadata } from "next";

/** A private local tool: keep it out of search results while the landing page is indexed. */
export const metadata: Metadata = {
  title: "Workspace",
  description: "Local Fennvox workspace for voice sessions, incidents and tool permissions.",
  alternates: { canonical: "/playground" },
  robots: { index: false, follow: false },
};
export default function PlaygroundLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
