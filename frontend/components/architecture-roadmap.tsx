"use client";
import { useState } from "react";
import {
  Check,
  ChevronRight,
  Circle,
  Flag,
  GitBranch,
  LockKeyhole,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
const items = [
  {
    id: "transport",
    title: "Sequenced audio transport",
    status: "Code checked",
    start: 0,
    end: 2,
    dependency: null,
    detail:
      "AudioWorklet framing, 16/44.1/48 kHz resampling, response epochs and playback clearing have deterministic tests. Browser microphone interoperability remains part of live acceptance.",
  },
  {
    id: "tools",
    title: "Grounded warehouse workflow",
    status: "Code checked",
    start: 0,
    end: 2,
    dependency: null,
    detail:
      "Typed tool validation, explicit confirmation, session isolation, duplicate prevention and transactional creation are covered by deterministic tests.",
  },
  {
    id: "models",
    title: "Local inference readiness",
    status: "Live check pending",
    start: 1,
    end: 3,
    dependency: "transport",
    detail:
      "Install the pinned local dependencies and download Whisper, Silero and Piper weights on the laptop. Confirm all models warm successfully. No model is trained.",
  },
  {
    id: "provider",
    title: "Groq provider verification",
    status: "Live check pending",
    start: 1,
    end: 3,
    dependency: "tools",
    detail:
      "The Groq key is present locally. An authorized real provider request remains unverified because this execution environment cannot reach the provider. Do not interpret key presence as validity.",
  },
  {
    id: "voice",
    title: "Microphone conversation acceptance",
    status: "Live check pending",
    start: 2,
    end: 4,
    dependency: "models",
    detail:
      "Run the maintenance scenario with headphones, interrupt the agent, hear a grounded response and confirm a ticket. Real audio must traverse the actual pipeline.",
  },
  {
    id: "measure",
    title: "WER and latency evaluation",
    status: "Live check pending",
    start: 3,
    end: 5,
    dependency: "voice",
    detail:
      "Run the reproducible audio evaluation and collect real browser acknowledgment samples. Publish WER, first-audio p50/p95 and interruption stop latency with sample counts. No benchmarks are invented.",
  },
  {
    id: "policy",
    title: "Usage ledger and tool policy",
    status: "Code checked",
    start: 0,
    end: 2,
    dependency: "tools",
    detail:
      "Idempotent per-turn units, unknown and partial usage reports, persistent policy rules and audits have deterministic coverage. Pricing and billing are outside this demo.",
  },
  {
    id: "portability",
    title: "Cross-device audio hardening",
    status: "Planned",
    start: 4,
    end: 6,
    dependency: "measure",
    detail:
      "A future improvement: validate more microphones, output devices and operating systems, then tune buffering and VAD using measured results. No delivery date is committed.",
  },
] as const;
const phases = [
  "Implemented",
  "Local setup",
  "Live acceptance",
  "Measurements",
  "Hardening",
  "Follow-up",
];
export function ArchitectureRoadmap() {
  const [selected, setSelected] = useState<string>("voice");
  const [filter, setFilter] = useState("all");
  const item = items.find((row) => row.id === selected)!;
  const visible = items.filter(
    (row) => filter === "all" || row.status === filter,
  );
  return (
    <div className="architecture-roadmap">
      <div className="roadmap-toolbar">
        <div>
          <Flag size={14} />
          <strong>Delivery roadmap</strong>
          <span>Dependencies and acceptance gates</span>
        </div>
        <Select
          aria-label="Roadmap status filter"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: "all", label: "All milestones" },
            ...(["Code checked", "Live check pending", "Planned"] as const).map(
              (value) => ({ value, label: value }),
            ),
          ]}
        />
      </div>
      <div className="roadmap-scroll">
        <div className="roadmap-timeline">
          <header>
            {phases.map((phase, index) => (
              <div key={phase}>
                <small>0{index + 1}</small>
                <span>{phase}</span>
              </div>
            ))}
          </header>
          <div className="roadmap-gates">
            <span>Code evidence</span>
            <span>Live verification pending</span>
            <span>Future scope</span>
          </div>
          <div className="roadmap-rows">
            {visible.map((row) => (
              <button
                type="button"
                key={row.id}
                aria-pressed={selected === row.id}
                onClick={() => setSelected(row.id)}
                className={`roadmap-row ${row.status === "Planned" ? "is-planned" : row.status === "Code checked" ? "is-checked" : "is-pending"}`}
              >
                <div
                  className="roadmap-task"
                  style={{
                    marginLeft: `${(row.start / 6) * 100}%`,
                    width: `${(Math.max(2, row.end - row.start) / 6) * 100}%`,
                  }}
                >
                  <div>
                    <GitBranch size={12} />
                    <strong>{row.title}</strong>
                    {row.status === "Code checked" ? (
                      <Check size={12} />
                    ) : (
                      <Circle size={11} />
                    )}
                  </div>
                  <span className="roadmap-bar">
                    <i />
                    <b />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
      <section className="roadmap-inspector">
        <div>
          <Badge
            tone={
              item.status === "Code checked"
                ? "success"
                : item.status === "Planned"
                  ? "neutral"
                  : "warning"
            }
          >
            {item.status}
          </Badge>
          <h3>{item.title}</h3>
          {item.dependency && (
            <span>
              <ChevronRight size={12} /> Depends on{" "}
              {items.find((row) => row.id === item.dependency)?.title}
            </span>
          )}
        </div>
        <p>{item.detail}</p>
      </section>
      <p className="hq-graph-footnote">
        <LockKeyhole size={11} />
        Bars show dependency phases, not elapsed time, promised dates or
        measured completion percentages.
      </p>
    </div>
  );
}
