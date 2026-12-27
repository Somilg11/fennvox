"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AudioLines,
  Cpu,
  Database,
  FileText,
  Headphones,
  Layers3,
  Mic,
  Radio,
  Search,
  Ticket,
  UserRound,
  Waves,
  Workflow,
  Wrench,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { type EngineHealth as Health } from "@/lib/use-voice";
type GraphNode = {
  id: string;
  label: string;
  detail: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  stage: number;
  kind: "lead" | "module" | "work" | "artifact" | "destination";
  icon: typeof Mic;
  group: string;
  note?: string;
  footer?: string;
};
const colors = [
  "#d28b43", "#4da3e4", "#a576d0", "#d354a5", "#4bada5", "#55a778"
];
export function ArchitectureGraph({
  health,
  connected,
  state,
  onInspect,
}: {
  health: Health | null;
  connected: boolean;
  state: string;
  onInspect: (index: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const element = viewport.current;
      if (element)
        element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function centerNode(element: HTMLButtonElement) {
    const scroll = viewport.current;
    if (!scroll) return;
    scroll.scrollTo({
      left: element.offsetLeft - (scroll.clientWidth - element.offsetWidth) / 2,
      top: element.offsetTop - (scroll.clientHeight - element.offsetHeight) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [hover, setHover] = useState<string | null>(null);
  const sarvam = health?.speech_backend === "sarvam";
  const modelStatus = health
    ? health.models_ready
      ? sarvam ? "Cloud configured" : "Models warm"
      : "Setup needed"
    : "Not observed";
  const nodes: GraphNode[] = [
    {
      id: "technician",
      label: "Technician",
      detail: "Microphone · text · confirmation",
      x: 350,
      y: 28,
      width: 220,
      height: 36,
      color: "#9898a1",
      stage: 0,
      kind: "lead",
      icon: UserRound,
      group: "browser",
    },
    {
      id: "session",
      label: "FastAPI session",
      detail: connected ? state : "Waiting for a call",
      x: 650,
      y: 28,
      width: 220,
      height: 36,
      color: "#9898a1",
      stage: 3,
      kind: "lead",
      icon: Workflow,
      group: "control",
    },
    ...[
      {
        id: "worklet",
        label: "AudioWorklet",
        detail: "16 kHz PCM",
        stage: 0,
        icon: Mic,
        group: "browser",
      },
      {
        id: "vad",
        label: sarvam ? "Energy VAD" : "Silero VAD",
        detail: modelStatus,
        stage: 1,
        icon: AudioLines,
        group: "local",
      },
      {
        id: "whisper",
        label: sarvam ? "Saaras STT" : "Whisper",
        detail: modelStatus,
        stage: 2,
        icon: Cpu,
        group: "local",
      },
      {
        id: "llm",
        label: health?.provider || "LLM provider",
        detail: health
          ? health.provider_ready
            ? "Key configured"
            : "Key needed"
          : "Not observed",
        stage: 7,
        icon: Layers3,
        group: "control",
      },
      {
        id: "tools",
        label: "Typed tools",
        detail: "4 capabilities",
        stage: 6,
        icon: Wrench,
        group: "control",
      },
      {
        id: "piper",
        label: sarvam ? "Bulbul TTS" : "Piper",
        detail: modelStatus,
        stage: 5,
        icon: Radio,
        group: "local",
      },
    ].map((node, index) => ({
      ...node,
      x: 85 + index * 166,
      y: 150,
      width: 154,
      height: 36,
      color: colors[index],
      kind: "module" as const,
    })),
    ...[
      {
        id: "transport",
        label: "Capture & transport",
        detail: "WebSocket · FVX1",
        note: "Sequenced PCM frames, bounded input buffering",
        footer: "512 samples / frame",
        stage: 0,
        icon: Waves,
      },
      {
        id: "utterance",
        label: "Speech pipeline",
        detail: sarvam ? "Endpoint → Saaras" : "VAD → Whisper",
        note: "Pre-roll, silence boundary, final transcription",
        footer: health
          ? `${health.silence_ms} ms end silence`
          : "Runtime not observed",
        stage: 2,
        icon: AudioLines,
      },
      {
        id: "evidence",
        label: "Equipment evidence",
        detail: "Synthetic warehouse",
        note: "Verified equipment and existing ticket records",
        footer: "Read actions · SQLite",
        stage: 6,
        icon: Database,
      },
      {
        id: "ticket",
        label: "Ticket workflow",
        detail: "Pydantic · confirmation",
        note: "Review the draft before creating a maintenance ticket",
        footer: "Explicit approval required",
        stage: 6,
        icon: Ticket,
      },
      {
        id: "speech",
        label: "Response audio",
        detail: sarvam ? "Bulbul → Web Audio" : "Piper → Web Audio",
        note: "Sentence-sized speech, ordered playback and barge-in",
        footer: "4-chunk playback window",
        stage: 5,
        icon: Headphones,
      },
    ].map((node, index) => ({
      ...node,
      x: 105 + index * 197.5,
      y: 300,
      width: 185,
      height: 136,
      color: colors[index],
      kind: "work" as const,
      group:
        index === 0
          ? "browser"
          : index === 1 || index === 4
            ? "local"
            : "control",
    })),
    ...[
      {
        id: "pcm",
        label: "PCM frames",
        detail: "16 kHz · mono",
        stage: 0,
        icon: Waves,
      },
      {
        id: "transcript",
        label: "Final transcript",
        detail: "No provisional text",
        stage: 2,
        icon: FileText,
      },
      {
        id: "assets",
        label: "Verified records",
        detail: "Tool evidence",
        stage: 6,
        icon: Database,
      },
      {
        id: "draft",
        label: "Drafts & tickets",
        detail: "Stored tool results",
        stage: 6,
        icon: Ticket,
      },
      {
        id: "audio",
        label: "Ordered PCM",
        detail: "Actual source rate",
        stage: 4,
        icon: Headphones,
      },
    ].map((node, index) => ({
      ...node,
      x: 105 + index * 197.5,
      y: 510,
      width: 185,
      height: 36,
      color: colors[index],
      kind: "artifact" as const,
      group: index === 0 || index === 4 ? "browser" : "control",
    })),
    ...[
      {
        id: "receive",
        label: "WebSocket input",
        detail: "Bounded receive task",
        stage: 0,
        icon: Waves,
      },
      {
        id: "context",
        label: "Conversation context",
        detail: "Per-session history",
        stage: 3,
        icon: Workflow,
      },
      {
        id: "sqlite",
        label: "SQLite persistence",
        detail: "Local database",
        stage: 6,
        icon: Database,
      },
      {
        id: "output",
        label: "AudioContext",
        detail: "Browser playback",
        stage: 4,
        icon: Headphones,
      },
    ].map((node, index) => ({
      ...node,
      x: 155 + index * 230,
      y: 628,
      width: 215,
      height: 36,
      color: colors[index + 1],
      kind: "destination" as const,
      group: index === 0 || index === 3 ? "browser" : "control",
    })),
  ];
  const edges: [string, string, number][] = [
    ["technician", "worklet", 0],
    ["technician", "vad", 1],
    ["technician", "tools", 4],
    ["session", "vad", 1],
    ["session", "whisper", 2],
    ["session", "llm", 3],
    ["session", "tools", 4],
    ["session", "piper", 5],
    ["worklet", "transport", 0],
    ["vad", "utterance", 1],
    ["whisper", "utterance", 2],
    ["llm", "evidence", 3],
    ["tools", "evidence", 4],
    ["tools", "ticket", 4],
    ["piper", "speech", 5],
    ["transport", "pcm", 0],
    ["utterance", "transcript", 1],
    ["evidence", "assets", 2],
    ["ticket", "draft", 3],
    ["speech", "audio", 4],
    ["pcm", "receive", 0],
    ["transcript", "context", 1],
    ["assets", "context", 2],
    ["assets", "sqlite", 2],
    ["draft", "sqlite", 3],
    ["audio", "output", 4],
  ];
  const adjacent = new Set(
    hover
      ? [
          hover,
          ...edges.flatMap(([from, to]) =>
            from === hover ? [to] : to === hover ? [from] : [],
          ),
        ]
      : [],
  );
  const matches = (node: GraphNode) =>
    (filter === "all" || node.group === filter) &&
    (!query ||
      `${node.label} ${node.detail} ${node.note || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()));
  const filtered = filter !== "all" || !!query;
  function edgePath(from: GraphNode, to: GraphNode) {
    const start = from.y + from.height;
    const end = to.y;
    const mid = start + (end - start) / 2;
    const direction = to.x >= from.x ? 1 : -1;
    const r = Math.min(7, Math.abs(to.x - from.x) / 2);
    return `M${from.x},${start} V${mid - r} Q${from.x},${mid} ${from.x + direction * r},${mid} H${to.x - direction * r} Q${to.x},${mid} ${to.x},${mid + r} V${end}`;
  }
  return (
    <div className="hq-graph-view">
      <div className="hq-graph-tools">
        <label>
          <Search size={13} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a stage..."
            aria-label="Find an architecture stage"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear stage search"
            >
              ×
            </button>
          )}
        </label>
        <Select
          aria-label="Architecture stage group"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: "all", label: "All stages" },
            { value: "browser", label: "Browser" },
            { value: "local", label: "Local inference" },
            { value: "control", label: "Control & tools" },
          ]}
        />
      </div>
      <div ref={viewport} className="hq-graph-scroll">
        <div
          className={`hq-graph ${hover ? "has-trace" : ""} ${filtered ? "has-filter" : ""}`}
        >
          <svg
            viewBox="0 0 1000 700"
            preserveAspectRatio="none"
            className="hq-graph-edges"
            aria-hidden="true"
          >
            {edges.map(([fromId, toId, color], index) => {
              const from = nodes.find((node) => node.id === fromId)!;
              const to = nodes.find((node) => node.id === toId)!;
              const highlighted = hover
                ? fromId === hover || toId === hover
                : false;
              return (
                <g
                  key={`${fromId}-${toId}`}
                  className={highlighted ? "is-traced" : ""}
                  style={
                    {
                      "--wire": colors[color],
                      "--delay": `${index * 15}ms`,
                    } as CSSProperties
                  }
                >
                  <path d={edgePath(from, to)} />
                  <circle cx={from.x} cy={from.y + from.height} r="2.6" />
                  <circle cx={to.x} cy={to.y} r="2.6" />
                </g>
              );
            })}
          </svg>
          {nodes.map((node) => (
            <button
              type="button"
              key={node.id}
              className={`hq-node hq-${node.kind} ${adjacent.has(node.id) ? "is-traced" : ""} ${matches(node) ? "is-match" : "is-dim"}`}
              style={
                {
                  left: `${(node.x - node.width / 2) / 10}%`,
                  top: node.y,
                  width: `${node.width / 10}%`,
                  height: node.height,
                  "--node-color": node.color,
                } as CSSProperties
              }
              onMouseEnter={() => setHover(node.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(node.id)}
              onBlur={() => setHover(null)}
              onClick={(event) => {
                centerNode(event.currentTarget);
                onInspect(node.stage);
              }}
              aria-label={`Inspect ${node.label}. ${node.detail}`}
            >
              <span className="hq-node-heading">
                <node.icon size={14} />
                <strong>{node.label}</strong>
                {node.kind !== "work" && <small>{node.detail}</small>}
                {node.kind === "module" && (
                  <i
                    className={
                      connected && node.id === "worklet"
                        ? "session-present"
                        : ""
                    }
                  />
                )}
              </span>
              {node.kind === "work" && (
                <>
                  <small className="hq-work-source">{node.detail}</small>
                  <div className="hq-work-note">
                    <span>
                      {node.stage === 6
                        ? "Server validated"
                        : "Engine boundary"}
                    </span>
                    <p>{node.note}</p>
                  </div>
                  <div className="hq-work-meter" aria-hidden="true">
                    {Array.from({ length: 18 }, (_, index) => (
                      <i key={index} />
                    ))}
                  </div>
                  <span className="hq-work-footer">
                    {node.footer}
                    {node.id === "ticket" && <em>Inspect</em>}
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="hq-graph-footnote">
        Hover to trace connections. Open any stage for its contract. Lines show
        dependencies; they do not simulate live traffic.
      </p>
    </div>
  );
}
