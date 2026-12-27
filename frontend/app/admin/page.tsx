import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin-dashboard";

export const metadata: Metadata = {
  title: "Admin",
  description: "Finish tickets, review calls and set the rules for the voice helper.",
  alternates: { canonical: "/admin" },
  robots: { index: false, follow: false },
};
export default function AdminPage() {
  return <AdminDashboard />;
}
