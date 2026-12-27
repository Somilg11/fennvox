"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";

function ShareLink({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="share-link">
      <Link href={path} target="_blank">{label} <ArrowUpRight size={14} /></Link>
      <button
        type="button"
        aria-label={`Copy link: ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />} <span role="status">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}

/** The two addresses an admin gives to everyone in the company. */
export function ShareLinks({ company }: { company: { call_link: string; board_link: string } }) {
  return (
    <div className="share-links">
      <span>Links for your workers</span>
      <ShareLink path={`/report/${company.call_link}`} label="Call link" />
      <ShareLink path={`/board/${company.board_link}`} label="Ticket board" />
    </div>
  );
}
