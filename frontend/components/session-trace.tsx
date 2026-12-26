"use client";
import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Check,
  ChevronRight,
  Headphones,
  Mic,
  Wrench,
  X,
} from "lucide-react";
import { FennMascot } from "./ui/fenn-mascot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/affect-button";
import { duration, exportJson } from "./operations-data";
export type TraceEvent = {
  id: number;
  at: string;
  kind: string;
  data: Record<string, unknown>;
};
const visibleKinds = new Set([
  "transcript",
  "tool",
  "turn",
  "failure",
  "interruption",
  "playback_stop",
]);
function lane(event: TraceEvent) {
  return event.kind === "tool"
    ? 2
    : event.kind === "playback_stop" ||
        (event.kind === "transcript" && event.data.role === "assistant")
      ? 3
      : event.kind === "transcript"
        ? 0
        : 1;
}
function title(event: TraceEvent) {
  if (event.kind === "tool")
    return String(event.data.name).replaceAll("_", " ");
  return (
    {
      transcript:
        event.data.role === "user" ? "Technician spoke" : "Response prepared",
      turn: "Turn finished",
      failure: "Response failed",
      interruption: "User interrupted",
      playback_stop: "Playback stopped",
    }[event.kind] || event.kind
  );
}
export function SessionTrace({
  events,
  sessionId,
}: {
  events: TraceEvent[];
  sessionId: string | null;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const rows = events.filter((event) => visibleKinds.has(event.kind));
  const active = rows.find((event) => event.id === selected) || rows.at(-1);
  const start = events[0] ? Date.parse(events[0].at) : 0;
  return (
    <section className="session-trace operations-view">
      <div className="trace-heading">
        <div>
          <Activity size={15} />
          <strong>Execution trace</strong>
          <Badge>{rows.length} events</Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowDownToLine size={13} />}
          disabled={!events.length}
          onClick={() =>
            exportJson(
              { session_id: sessionId, events },
              "fennvox-session-trace.json",
            )
          }
        >
          Export trace
        </Button>
      </div>
      {!sessionId ? (
        <div className="trace-empty mascot-trace-empty"><FennMascot size={48} expression="searching"/>Select a session to inspect its recorded handoffs.</div>
      ) : (
        <div className="trace-layout">
          <div className="trace-board">
            <div className="trace-lanes">
              {[
                [Mic, "Technician"],
                [Activity, "Engine"],
                [Wrench, "Tools"],
                [Headphones, "Response"],
              ].map(([Icon, label]) => {
                const LaneIcon = Icon as typeof Activity;
                return (
                  <div key={String(label)}>
                    <LaneIcon size={13} />
                    {String(label)}
                  </div>
                );
              })}
            </div>
            <div className="trace-event-list">
              {rows.map((event) => (
                <button
                  key={event.id}
                  className={`trace-event ${active?.id === event.id ? "is-selected" : ""}`}
                  onClick={() => setSelected(event.id)}
                >
                  <time>
                    +{duration(Math.max(0, Date.parse(event.at) - start))}
                  </time>
                  <div className="trace-track">
                    <span
                      style={{ gridColumn: lane(event) + 1 }}
                      className={`trace-node lane-${lane(event)} ${event.kind === "failure" || event.data.ok === false ? "trace-failed" : ""}`}
                    >
                      {event.kind === "tool" ? (
                        event.data.ok ? (
                          <Check size={11} />
                        ) : (
                          <X size={11} />
                        )
                      ) : (
                        <i />
                      )}
                    </span>
                  </div>
                  <span className="trace-event-label">{title(event)}</span>
                  <ChevronRight size={12} />
                </button>
              ))}
              {!rows.length && (
                <div className="trace-empty mascot-trace-empty"><FennMascot size={45} expression="no-results"/>This session has no recorded workflow events.</div>
              )}
            </div>
          </div>
          <aside className="trace-inspector">
            <span className="detail-eyebrow">EVENT DETAILS</span>
            <h3>{active ? title(active) : "No event selected"}</h3>
            {active && (
              <>
                <time>{new Date(active.at).toLocaleString()}</time>
                <Badge
                  tone={
                    active.kind === "failure" || active.data.ok === false
                      ? "danger"
                      : "neutral"
                  }
                >
                  {active.kind}
                </Badge>
                {typeof active.data.text === "string" && (
                  <p className="trace-message">{active.data.text}</p>
                )}
                <dl>
                  {[
                    "stt_ms",
                    "llm_ms",
                    "tts_ms",
                    "first_audio_ms",
                    "ms",
                  ].flatMap((key) =>
                    typeof active.data[key] === "number"
                      ? [
                          <div key={key}>
                            <dt>{key.replaceAll("_", " ")}</dt>
                            <dd>{duration(active.data[key] as number)}</dd>
                          </div>,
                        ]
                      : [],
                  )}
                </dl>
                <details>
                  <summary>Recorded payload</summary>
                  <pre>{JSON.stringify(active.data, null, 2)}</pre>
                </details>
              </>
            )}
            <p className="trace-disclaimer">
              Persisted events in server order. The response lane records
              prepared speech, not proof it was heard.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
