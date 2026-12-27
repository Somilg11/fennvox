"use client";

import { FennMascot } from "./ui/fenn-mascot";
import { RemoteState } from "./remote-state";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ShieldCheck,
  LockKeyhole,
  Braces,
  Check,
  Clock3,
  Download,
  Ticket,
  Wrench,
  X,
} from "lucide-react";
import {
  duration,
  exportJson,
  number,
  type Permissions,
} from "./operations-data";
import { Button } from "@/components/ui/affect-button";
import { Badge } from "@/components/ui/badge";

export type Turn = {
  source: string;
  usage_complete?: boolean;
  stt_ms?: number;
  llm_ms?: number;
  tts_ms?: number;
  first_audio_ms?: number;
  tokens?: { input: number; output: number };
};
export type Analytics = {
  conversations: number;
  tickets: number;
  interruptions: number;
  tokens: { input: number; output: number };
  turns: Turn[];
  tool_outcomes: { success: number; failure: number };
  playback_stops: { ms: number }[];
  activity_days: string[];
  tool_activity: { day: string; name: string; count: number }[];
  daily_sessions: { day: string; count: number }[];
  window: string;
  state_time?: Record<string, number>;
  permissions?: Permissions;
};
const SERIES = [
  { key: "stt_ms", label: "Transcription", color: "#4ba8ec" },
  { key: "llm_ms", label: "LLM decisions", color: "#b38aeb" },
  { key: "tts_ms", label: "Speech synthesis", color: "#e3a35d" },
] as const;
const TOOLS = [
  "lookup_equipment",
  "list_existing_tickets",
  "draft_ticket",
  "create_ticket",
];
function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}
const timing = (value: number | null) =>
  value === null
    ? "No samples"
    : value >= 1000
      ? `${(value / 1000).toFixed(2)} s`
      : `${Math.round(value)} ms`;
function PanelTitle({
  icon,
  title,
  meta,
}: {
  icon: ReactNode;
  title: string;
  meta?: ReactNode;
}) {
  return (
    <div className="dashboard-panel-title">
      <div>
        <span>{icon}</span>
        <h2>{title}</h2>
      </div>
      {meta}
    </div>
  );
}
function LineChart({ turns, onStart }: { turns: Turn[]; onStart: () => void }) {
  const max = Math.max(
    1,
    ...turns.flatMap((t) => SERIES.map((s) => t[s.key] || 0)),
  );
  const width = 760,
    height = 250,
    top = 15,
    bottom = 215,
    left = 48,
    right = 745;
  const y = (v: number) => bottom - (v / max) * (bottom - top);
  const x = (i: number) =>
    left + (i / Math.max(1, turns.length - 1)) * (right - left);
  return (
    <div className="latency-plot">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          turns.length
            ? `Measured inference timings over ${turns.length} microphone turns`
            : "Empty latency chart, no recorded microphone turns"
        }
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={left}
              x2={right}
              y1={y(max * f)}
              y2={y(max * f)}
              stroke="#2c2c30"
              strokeWidth="1"
            />
            <text x="0" y={y(max * f) + 4} fill="#7e7e86" fontSize="10">
              {turns.length ? `${Math.round(max * f)}` : f === 0 ? "0" : ""}
            </text>
          </g>
        ))}
        {SERIES.map((s) => {
          const points = turns.flatMap((t, i) =>
            typeof t[s.key] === "number" ? [{ x: x(i), y: y(t[s.key]!) }] : [],
          );
          return (
            <g key={s.key}>
              {points.length > 1 && (
                <path
                  d={points
                    .map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`)
                    .join(" ")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              )}
              {points.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={points.length === 1 ? 3 : 2}
                  fill={s.color}
                />
              ))}
            </g>
          );
        })}
        {turns.length > 0 &&
          [0, Math.floor((turns.length - 1) / 2), turns.length - 1]
            .filter((v, i, a) => a.indexOf(v) === i)
            .map((i) => (
              <text
                key={i}
                x={x(i)}
                y="240"
                textAnchor={
                  i === 0 ? "start" : i === turns.length - 1 ? "end" : "middle"
                }
                fill="#7e7e86"
                fontSize="10"
              >
                Turn {i + 1}
              </text>
            ))}
      </svg>
      {!turns.length && (
        <div className="chart-no-data">
          <FennMascot size={56} expression="no-results"/>
          <strong>No microphone turns recorded</strong>
          <span>Run a conversation to see the pipeline timings.</span>
          <button onClick={onStart}>
            Open playground <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
function ActivityGrid({ data }: { data: Analytics | null }) {
  const days = data?.activity_days || [];
  const max = Math.max(
    1,
    ...(data?.tool_activity?.map((item) => item.count) || []),
  );
  return (
    <div
      className="tool-heatmap"
      role="img"
      aria-label={TOOLS.map(
        (tool) =>
          `${tool.replaceAll("_", " ")}: ${data?.tool_activity.filter((row) => row.name === tool).reduce((sum, row) => sum + row.count, 0) || 0} calls`,
      ).join("; ")}
    >
      {TOOLS.map((tool, row) => (
        <div className="heatmap-row" key={tool}>
          <span>{tool.replaceAll("_", " ")}</span>
          <div>
            {days.length
              ? days.map((day) => {
                  const count =
                    data?.tool_activity?.find(
                      (item) => item.day === day && item.name === tool,
                    )?.count || 0;
                  return (
                    <i
                      key={day}
                      title={`${day} · ${tool}: ${count} calls`}
                      style={{
                        background: count
                          ? ["#4ba8ec", "#ba8aec", "#e6ad58", "#6cc4a0"][row]
                          : "#303034",
                        opacity: count ? 0.35 + (0.65 * count) / max : 1,
                      }}
                    />
                  );
                })
              : Array.from({ length: 14 }, (_, i) => (
                  <i key={i} title="No recorded data" />
                ))}
          </div>
        </div>
      ))}
      <div className="heatmap-axis">
        <span>UTC · last 14 days</span>
        <span>
          {data?.tool_activity?.reduce((sum, item) => sum + item.count, 0) || 0}{" "}
          calls
        </span>
      </div>
    </div>
  );
}
export function AnalyticsDashboard({
  data,
  onOpenPlayground,
  onNavigate,
  runtime,
  error,
  onRetry,
}: {
  data: Analytics | null;
  error?: string | null;
  onRetry: () => void;
  onOpenPlayground: () => void;
  onNavigate: (view: "usage" | "permissions" | "history") => void;
  runtime: {
    state: string;
    connected: boolean;
    hasDraft: boolean;
    verified: boolean;
    ticket: string | null;
  };
}) {
  const [details, setDetails] = useState(false);
  const turns = (data?.turns || [])
    .filter((turn) => turn.source === "microphone")
    .toReversed()
    .slice(-24);
  const audio = turns.flatMap((turn) =>
    turn.first_audio_ms === undefined ? [] : [turn.first_audio_ms],
  );
  const p50 = percentile(audio, 0.5),
    p95 = percentile(audio, 0.95);
  const tokenTurns = (data?.turns || [])
    .filter((turn) => turn.tokens && turn.usage_complete === true)
    .slice(0, 28)
    .toReversed();
  const tokenMax = Math.max(
    1,
    ...tokenTurns.map((turn) => turn.tokens!.input + turn.tokens!.output),
  );
  const tokenAverage = tokenTurns.length
    ? tokenTurns.reduce(
        (sum, turn) => sum + turn.tokens!.input + turn.tokens!.output,
        0,
      ) / tokenTurns.length
    : 0;
  const states = [
    {
      label: "Listening",
      ms: data?.state_time?.listening || 0,
      color: "#4ba8ec",
    },
    {
      label: "Processing",
      ms:
        (data?.state_time?.transcribing || 0) +
        (data?.state_time?.thinking || 0),
      color: "#b38aeb",
    },
    {
      label: "Speaking",
      ms: data?.state_time?.speaking || 0,
      color: "#e47bba",
    },
    {
      label: "Other",
      ms: (data?.state_time?.interrupted || 0) + (data?.state_time?.error || 0),
      color: "#e5ba55",
    },
  ];
  const stateTotal = states.reduce((sum, row) => sum + row.ms, 0);
  const callTotal =
    data?.tool_activity.reduce((sum, row) => sum + row.count, 0) || 0;
  const success = data?.tool_outcomes.success || 0,
    failure = data?.tool_outcomes.failure || 0;
  const today = data?.activity_days.at(-1);
  const todayCalls =
    data?.tool_activity
      .filter((row) => row.day === today)
      .reduce((sum, row) => sum + row.count, 0) || 0;
  const rules = data?.permissions?.rules || [];
  const phase = runtime.ticket
    ? 4
    : runtime.hasDraft
      ? 3
      : runtime.verified
        ? 2
        : 0;
  const stages = ["Listen", "Look up", "Review", "Confirm", "Created"];
  function panel(icon: ReactNode, title: string, open: () => void) {
    return (
      <header className="overview-card-head">
        <div>
          <span className="overview-icon">{icon}</span>
          <h2>{title}</h2>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={open}
          iconRight={<ArrowRight size={13} />}
        >
          Open
        </Button>
      </header>
    );
  }
  if (!data)
    return (
      <RemoteState
        title="Observed engine activity"
        error={error}
        onRetry={onRetry}
      />
    );
  return (
    <div className="analytics-dashboard operations-view" aria-busy={!data}>
      <div className="operations-toolbar">
        <span>
          <span className={`dot ${data ? "green" : ""}`} />
          Observed engine activity
        </span>
        <Button
          variant="secondary"
          size="sm"
          icon={<Download size={13} />}
          disabled={!data}
          onClick={() => exportJson(data, "fennvox-analytics.json")}
        >
          Export
        </Button>
      </div>
      {error && (
        <p role="alert" className="operations-error">
          {error}
        </p>
      )}
      <div className="overview-kpis">
        {[
          ["Conversations", data?.conversations],
          ["Confirmed tickets", data?.tickets],
          ["Interruptions", data?.interruptions],
          [
            "Tool success",
            success + failure
              ? `${Math.round((success / (success + failure)) * 100)}%`
              : "No calls",
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>
              {typeof value === "number" ? (
                <AnimatedNumber value={value} />
              ) : (
                (value ?? "···")
              )}
            </strong>
          </div>
        ))}
      </div>
      <div className="agent-overview-grid">
        <section className="overview-card">
          {panel(<Wrench size={17} />, "Tool calls", () =>
            onNavigate("history"),
          )}
          <div className="overview-card-body overview-split">
            <div className="overview-number">
              <Badge>TODAY · {todayCalls}</Badge>
              <strong>
                <AnimatedNumber value={callTotal} />
                <span> calls</span>
              </strong>
              <p>14 days · 4 typed tools</p>
              <div className="tiny-outcomes">
                <i />
                {success} succeeded <i className="failed" />
                {failure} failed
              </div>
            </div>
            <ActivityGrid data={data} />
          </div>
        </section>
        <section className="overview-card">
          {panel(<Clock3 size={17} />, "Observed state time", () =>
            setDetails((value) => !value),
          )}
          <div className="overview-card-body">
            <div className="time-total">
              <strong>
                {stateTotal ? duration(stateTotal) : "No intervals"}
              </strong>
              <div>
                {states.map((row) => (
                  <span key={row.label}>
                    <i style={{ background: row.color }} />
                    {row.label}
                  </span>
                ))}
              </div>
            </div>
            <div
              className="state-ticks"
              aria-label="Recorded state duration distribution"
            >
              {Array.from({ length: 64 }, (_, index) => {
                let cumulative = 0;
                const row = states.find((row) => {
                  cumulative += stateTotal ? (row.ms / stateTotal) * 64 : 0;
                  return index < cumulative;
                });
                return (
                  <i
                    key={index}
                    style={{
                      background: row?.color || "#303034",
                      animationDelay: `${index * 7}ms`,
                    }}
                  />
                );
              })}
            </div>
            <div className="time-breakdown">
              {states.map((row) => (
                <div key={row.label} style={{ borderColor: row.color }}>
                  <strong>{duration(row.ms)}</strong>
                  <small className="state-name">{row.label}</small>
                  <small>
                    {stateTotal ? Math.round((row.ms / stateTotal) * 100) : 0}%
                  </small>
                </div>
              ))}
            </div>
            <p className="overview-note">
              Completed state intervals, excluding idle. Wall time, not CPU
              utilization.
            </p>
          </div>
        </section>
        <section className="overview-card">
          {panel(<Braces size={17} />, "Tokens per turn", () =>
            onNavigate("usage"),
          )}
          <div className="overview-card-body">
            <div className="token-summary">
              <strong>
                {tokenTurns.length ? (
                  <AnimatedNumber value={Math.round(tokenAverage)} />
                ) : (
                  "No reports"
                )}
              </strong>
              <span>average / turn</span>
              <Badge tone="neutral">{tokenTurns.length} complete reports</Badge>
            </div>
            <div className="overview-token-bars">
              {tokenTurns.map((turn, index) => (
                <div
                  key={index}
                  title={`${turn.tokens!.input} input, ${turn.tokens!.output} output tokens`}
                >
                  <span
                    style={{
                      height: `${(turn.tokens!.input / tokenMax) * 100}%`,
                      animationDelay: `${index * 12}ms`,
                    }}
                  />
                  <i
                    style={{
                      height: `${(turn.tokens!.output / tokenMax) * 100}%`,
                      animationDelay: `${index * 12}ms`,
                    }}
                  />
                </div>
              ))}
              {!tokenTurns.length && (
                <p className="muted">
                  Provider usage appears after a reported turn.
                </p>
              )}
            </div>
            <div className="overview-legend">
              <span>
                <i style={{ background: "#64bca2" }} />
                Input
              </span>
              <span>
                <i style={{ background: "#b38aeb" }} />
                Output
              </span>
              <small>See Usage for interrupted turns and coverage</small>
            </div>
          </div>
        </section>
        <section className="overview-card">
          {panel(<ActivityIcon />, "Response time", () =>
            setDetails((value) => !value),
          )}
          <div className="overview-card-body overview-split">
            <div className="overview-number">
              <Badge tone="purple">{audio.length} samples</Badge>
              <strong>{timing(p50)}</strong>
              <p>First audio · median</p>
              <small>p95 {timing(p95)}</small>
            </div>
            <div className="response-range">
              <div
                className="latency-bars"
                role="img"
                aria-label="First audio latency by microphone turn"
              >
                {audio.map((value, index) => (
                  <i
                    key={index}
                    title={`Turn ${index + 1}: ${timing(value)}`}
                    style={{
                      height: `${(value / Math.max(1, ...audio)) * 100}%`,
                      background:
                        p95 !== null && value >= p95 ? "#df92b8" : "#4089ac",
                      animationDelay: `${index * 18}ms`,
                    }}
                  />
                ))}
                {!audio.length && (
                  <span className="muted">No microphone measurements</span>
                )}
              </div>
              <p>End of speech to browser playback acknowledgment</p>
              <small>
                Playback stop p50:{" "}
                {timing(
                  percentile(
                    data?.playback_stops.map((row) => row.ms) || [],
                    0.5,
                  ),
                )}
              </small>
            </div>
          </div>
        </section>
        <section className="overview-card">
          {panel(<Ticket size={17} />, "Ticket workflow", onOpenPlayground)}
          <div className="overview-card-body">
            <div className="workflow-title">
              <strong>
                {runtime.ticket
                  ? "Ticket created"
                  : runtime.hasDraft
                    ? "Waiting for confirmation"
                    : runtime.connected
                      ? "Conversation active"
                      : "Ready for a conversation"}
              </strong>
              <Badge tone={runtime.connected ? "info" : "neutral"} dot>
                {runtime.connected ? runtime.state : "Not connected"}
              </Badge>
            </div>
            <div className="workflow-rail">
              {stages.map((stage, index) => (
                <div
                  key={stage}
                  className={`${index < phase ? "complete" : ""} ${index === phase ? "current" : ""}`}
                >
                  <span>{index < phase ? <Check size={12} /> : index + 1}</span>
                  <small>{stage}</small>
                </div>
              ))}
            </div>
            <p className="overview-note">
              {runtime.ticket
                ? `Stored result: ${runtime.ticket}`
                : "The agent looks up equipment, prepares a draft and waits for your approval."}
            </p>
          </div>
        </section>
        <section className="overview-card">
          {panel(<ShieldCheck size={17} />, "Tool permissions", () =>
            onNavigate("permissions"),
          )}
          <div className="overview-card-body">
            <div className="workflow-title">
              <strong>Confirm before creating</strong>
              <Badge tone="success" icon={<LockKeyhole size={11} />}>
                Server enforced
              </Badge>
            </div>
            <div className="overview-policy-rows">
              {rules.map((rule) => (
                <div key={rule.name}>
                  <span>{rule.label}</span>
                  <span>
                    <i className={rule.enabled ? "enabled" : ""} />
                    {rule.enabled
                      ? rule.confirmation
                        ? "Ask every time"
                        : "On its own"
                      : "Blocked"}
                  </span>
                </div>
              ))}
              {!rules.length && (
                <p className="muted">
                  Connect the local backend to load policy.
                </p>
              )}
            </div>
            <p className="overview-note">
              {rules.filter((rule) => rule.enabled).length} enabled · Explicit
              confirmation cannot be disabled.
            </p>
          </div>
        </section>
      </div>
      {details && (
        <section className="operation-surface inference-details">
          <PanelTitle
            title="Pipeline observations"
            icon={<ActivityIcon />}
            meta={
              <Button
                variant="ghost"
                size="sm"
                iconRight={<X size={13} />}
                onClick={() => setDetails(false)}
              >
                Close
              </Button>
            }
          />
          <LineChart turns={turns} onStart={onOpenPlayground} />
          <div className="chart-series">
            {SERIES.map((row) => (
              <span key={row.key}>
                <i style={{ background: row.color }} />
                {row.label}
              </span>
            ))}
          </div>
          <p className="overview-note">
            Timings include end-of-turn silence. Playback acknowledgments are
            not acoustic measurements.
          </p>
        </section>
      )}
      <p className="analytics-footnote">
        {data?.window || "Waiting for the local backend."} Usage records
        available provider reports separately, including interrupted turns.
      </p>
    </div>
  );
}
function AnimatedNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const previous = useRef(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setShown(value), 0);
      previous.current = value;
      return () => clearTimeout(id);
    }
    const from = previous.current;
    previous.current = value;
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 380);
      setShown(
        Math.round(from + (value - from) * (1 - Math.pow(1 - progress, 3))),
      );
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{number(shown)}</>;
}
function ActivityIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M2 12h4l3-7 5 14 3-7h5" />
    </svg>
  );
}
