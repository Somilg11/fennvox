"use client";
import { FennMascot } from "./ui/fenn-mascot";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, History, ShieldCheck, Wrench } from "lucide-react";
import {
  LANDING_SAMPLE_PERMISSIONS,
  LANDING_SAMPLE_SESSIONS,
} from "@/lib/landing-sample-data";
import type { Analytics } from "./analytics-dashboard";

/** Passive landing fixtures are illustrative and never written to the API. */
export function LandingRecords({ analytics }: { analytics: Analytics | null }) {
  const sessions = { data: LANDING_SAMPLE_SESSIONS, error: null };
  const permissions = { data: LANDING_SAMPLE_PERMISSIONS, error: null };
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!document.hidden && !preference.matches)
        setPhase((value) => (value + 1) % 4);
    }, 5000);
    return () => clearInterval(timer);
  }, []);
  const tools = [
    "lookup_equipment",
    "list_existing_tickets",
    "draft_ticket",
    "create_ticket",
  ];
  const rule = permissions.data?.rules.find(
    (item) => item.name === tools[phase],
  );
  const activity =
    analytics?.tool_activity.filter((item) => item.name === tools[phase]) ?? [];
  const total = activity.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="landing-records-grid">
      <article className="record-card" data-reveal>
        <div className="record-visual" aria-hidden="true">
          <div className="record-visual-heading">
            <History size={16} />
            Recent conversations
          </div>
          <div className="passive-records" key={`sessions-${phase}`}>
            {sessions.data?.length ? (
              sessions.data.slice(0, 5).map((item, index) => (
                <div
                  className="record-row"
                  data-highlighted={
                    index === phase % Math.min(5, sessions.data!.length)
                  }
                  key={item.id}
                >
                  <span>
                    {item.provider}
                    <small>{item.model}</small>
                  </span>
                  <small>{item.ended ? "Ended" : "Open"}</small>
                </div>
              ))
            ) : (
              <div className="passive-empty">
                <FennMascot size={52} expression={sessions.error?"offline":"ready"}/>
                <p>
                  {sessions.error
                    ? "Local records unavailable"
                    : "Your next conversation starts the record."}
                </p>
              </div>
            )}
          </div>
        </div>
        <footer>
          <h3>
            <Link href="/playground?view=history">
              Session history <ArrowUpRight size={13} />
            </Link>
          </h3>
          <p>Review transcripts and outcomes, conversation by conversation.</p>
        </footer>
      </article>
      <article className="record-card" data-reveal>
        <div className="record-visual" aria-hidden="true">
          <div className="record-visual-heading">
            <Wrench size={16} />
            Tool activity
          </div>
          <div className="passive-records" key={`tools-${phase}`}>
            <span className="passive-tool-name">
              {tools[phase].replaceAll("_", " ")}
            </span>
            <strong className="record-total">
              {analytics ? total.toLocaleString("en") : "—"}
              <small>recorded calls</small>
            </strong>
            <div className="passive-tool-dots">
              {Array.from({ length: 14 }, (_, index) => {
                const day =
                  analytics?.activity_days[
                    index % Math.max(1, analytics.activity_days.length)
                  ];
                const count = activity
                  .filter((item) => item.day === day)
                  .reduce((sum, item) => sum + item.count, 0);
                return <i key={index} data-active={count > 0} />;
              })}
            </div>
          </div>
        </div>
        <footer>
          <h3>
            <Link href="/playground?view=analytics">
              Tool activity <ArrowUpRight size={13} />
            </Link>
          </h3>
          <p>Follow grounded lookups, drafts and confirmed actions.</p>
        </footer>
      </article>
      <article className="record-card" data-reveal>
        <div className="record-visual" aria-hidden="true">
          <div className="record-visual-heading">
            <ShieldCheck size={16} />
            Server policy
          </div>
          <div className="passive-records" key={`policy-${phase}`}>
            {permissions.data?.rules.map((item) => (
              <div
                className="record-row"
                data-highlighted={item.name === rule?.name}
                key={item.name}
              >
                <span>{item.label}</span>
                <small
                  className="passive-policy-state"
                  data-enabled={item.enabled}
                >
                  {item.enabled
                    ? item.confirmation
                      ? "Ask first"
                      : "Enabled"
                    : "Blocked"}
                </small>
              </div>
            )) ?? (
              <div className="passive-empty">
                <FennMascot size={52} expression={permissions.error?"offline":"working"}/>
                <p>
                  {permissions.error
                    ? "Local policy unavailable"
                    : "Reading server policy…"}
                </p>
              </div>
            )}
          </div>
        </div>
        <footer>
          <h3>
            <Link href="/playground?view=permissions">
              Permissions <ArrowUpRight size={13} />
            </Link>
          </h3>
          <p>Set the boundaries. Keep ticket confirmation in your hands.</p>
        </footer>
      </article>
    </div>
  );
}
