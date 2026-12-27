"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { FloorHeader } from "./floor-header";

/** Where the installed app opens: goes on to the company this phone last called. */
export function FindCompany() {
  const router = useRouter();
  useEffect(() => {
    const company = localStorage.getItem("fennvox-company");
    if (company) router.replace(`/report/${encodeURIComponent(company)}`);
  }, [router]);
  return (
    <div className="floor call-page">
      <FloorHeader />
      <main className="call-main">
        <section className="call-intro">
          <h1>Open your company link</h1>
          <p>Every company has its own link for reporting problems. Ask your supervisor for it.</p>
          <p lang="hi">हर कंपनी का अपना लिंक होता है। अपने सुपरवाइज़र से लिंक लीजिए।</p>
        </section>
        <Link className="call-board-link" href="/admin">I am an admin</Link>
      </main>
    </div>
  );
}
