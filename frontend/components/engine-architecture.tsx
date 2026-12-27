"use client";
import { AudioContract } from "./audio-contract";
import { StateInvestigation } from "./state-investigation";
import { ArchitectureGraph } from "./architecture-graph";
import { ArchitectureRoadmap } from "./architecture-roadmap";
import { StageDialog } from "./ui/stage-dialog";
import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Check,
  Circle,
  Cpu,
  GitBranch,
  Headphones,
  Layers3,
  LockKeyhole,
  Mic,
  Radio,
  Workflow,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/affect-button";
import { type EngineHealth as Health } from "@/lib/use-voice";
const stages = [
  {
    id: "capture",
    label: "Audio capture",
    sub: "Browser · AudioWorklet",
    icon: Mic,
    tone: "blue",
    input: "Explicit microphone permission",
    output: "FVX1 PCM16 frames at 16 kHz",
    notes: [
      "32-tap continuous FIR resampling preserves phase between render quanta.",
      "512 samples per packet, 32 ms, with strictly increasing sequence numbers.",
      "Browser echo cancellation is requested. Headphones remain recommended.",
    ],
    boundary: "Browser thread + audio worklet",
  },
  {
    id: "vad",
    label: "Speech boundaries",
    sub: "Local · Silero VAD",
    icon: AudioLines,
    tone: "purple",
    input: "512-sample PCM frames",
    output: "Bounded, completed utterance",
    notes: [
      "Independent recurrent VAD state and pre-roll per session.",
      "Speech start cancels the previous response before persistence.",
      "Hysteresis uses 0.6 start and 0.4 continuation thresholds.",
    ],
    boundary: "Dedicated VAD executor",
  },
  {
    id: "stt",
    label: "Transcription",
    sub: "Local · Faster Whisper",
    icon: Cpu,
    tone: "purple",
    input: "Completed 16 kHz utterance",
    output: "Final English transcript",
    notes: [
      "Shared model is loaded and warmed once.",
      "One worker bounds local inference concurrency.",
      "Only final transcripts are emitted. No simulated partial results.",
    ],
    boundary: "Dedicated STT executor",
  },
  {
    id: "session",
    label: "Conversation control",
    sub: "FastAPI · asyncio",
    icon: Workflow,
    tone: "amber",
    input: "Final transcript + session history",
    output: "Scoped provider decisions",
    notes: [
      "Input continues on a separate task while the response is generated.",
      "Response IDs reject stale output after barge-in.",
      "Bounded history, turn timeouts and five decision steps per response.",
    ],
    boundary: "Async session task",
  },
  {
    id: "playback",
    label: "Ordered playback",
    sub: "Browser · Web Audio",
    icon: Headphones,
    tone: "blue",
    input: "PCM chunks with source rate",
    output: "Scheduled audio + acknowledgments",
    notes: [
      "AudioBuffers use the transmitted source rate. Web Audio handles device resampling.",
      "The browser clears all queued sources when a new response epoch arrives.",
      "Acknowledgment timings do not establish acoustic latency.",
    ],
    boundary: "AudioContext scheduling",
  },
  {
    id: "tts",
    label: "Speech synthesis",
    sub: "Local · Piper",
    icon: Radio,
    tone: "green",
    input: "Sentences grounded in tool results",
    output: "PCM16 in chunks of at most 32,000 bytes",
    notes: [
      "Local synthesis runs in a single dedicated worker.",
      "The next sentence can be synthesized while queued audio plays.",
      "A late native result is discarded after its response is cancelled.",
    ],
    boundary: "Dedicated TTS executor",
  },
  {
    id: "tools",
    label: "Validated actions",
    sub: "Pydantic · SQLite",
    icon: Wrench,
    tone: "amber",
    input: "Typed arguments + tool policy",
    output: "Verified records or explicit error",
    notes: [
      "Equipment must be looked up before it can be used in a draft.",
      "Only the active, presented draft can receive a confirmation grant.",
      "Creation rechecks policy inside an idempotent database transaction.",
    ],
    boundary: "Tools + transactional persistence",
  },
  {
    id: "llm",
    label: "Tool decisions",
    sub: "Groq · Gemini · OpenAI",
    icon: GitBranch,
    tone: "purple",
    input: "Bounded context + tool schemas",
    output: "Streamed typed tool decision",
    notes: [
      "Provider credentials stay on the server.",
      "The model selects actions and extracts details. It cannot authorize creation.",
      "Canonical speech is rendered after validation, using actual tool results.",
    ],
    boundary: "Async network client",
  },
] as const;
export type EngineTab = "topology" | "states" | "protocol" | "roadmap";
export function EngineArchitecture({
  health,
  state,
  connected,
  onOpenPlayground,
  initialTab = "topology",
}: {
  health: Health | null;
  state: string;
  connected: boolean;
  onOpenPlayground: () => void;
  initialTab?: EngineTab;
}) {
  const [selected, setSelected] = useState(3);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [tab, setTab] = useState<EngineTab>(initialTab);
  return (
    <div className="operations-view engine-hq">
      <div className="operations-toolbar">
        <span>
          <Layers3 size={14} />
          Engine map{" "}
          <Badge tone={connected ? "info" : "neutral"} dot>
            {connected ? state : "No active session"}
          </Badge>
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenPlayground}
          iconRight={<ArrowRight size={13} />}
        >
          Open playground
        </Button>
      </div>
      <div className="engine-summary">
        {[
          ["Transport", "WebSocket", "PCM16 · 16 kHz"],
          ["Inference", health?.speech_backend === "sarvam" ? "Sarvam cloud" : "Local workers", health?.speech_backend === "sarvam" ? "Local endpointing · cloud STT/TTS" : "VAD / STT / TTS"],
          [
            "Decisions",
            health?.provider || "Not connected",
            health?.model || "Provider not observed",
          ],
          ["Actions", "4 typed tools", "Confirmation required"],
        ].map(([label, value, detail]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{detail}</small>
          </div>
        ))}
      </div>
      <div className="engine-hq-grid">
        <section className="engine-board operation-surface">
          <header className="engine-board-header">
            <div className="segmented">
              {(["topology", "states", "protocol", "roadmap"] as const).map(
                (value) => (
                  <button
                    key={value}
                    aria-pressed={tab === value}
                    onClick={() => setTab(value)}
                  >
                    {value === "topology"
                      ? "Pipeline"
                      : value === "states"
                        ? "State machine"
                        : value === "protocol"
                          ? "Audio contract"
                          : "Roadmap"}
                  </button>
                ),
              )}
            </div>
            <span>
              <span className="dot" />
              Implemented design
            </span>
          </header>
          {tab === "topology" && (
            <ArchitectureGraph
              health={health}
              connected={connected}
              state={state}
              onInspect={(index) => {
                setSelected(index);
                setInspectOpen(true);
              }}
            />
          )}
          {tab === "roadmap" && <ArchitectureRoadmap />}
          {tab === "states" && (
            <StateInvestigation state={state} connected={connected} />
          )}
          {tab === "protocol" && <AudioContract health={health} />}
        </section>
        {inspectOpen && (
          <StageDialog onClose={() => setInspectOpen(false)}>
            <EngineStageInspector
              index={selected}
              health={health}
              connected={connected}
            />
          </StageDialog>
        )}
      </div>
    </div>
  );
}

export function EngineStageInspector({
  index,
  health,
  connected,
}: {
  index: number;
  health: Health | null;
  connected: boolean;
}) {
  const baseNode = stages[index] || stages[0];
  const speech = health?.speech_backend === "sarvam";
  const node = speech && index === 1 ? {
    ...baseNode, sub: "Local · energy endpointing", boundary: "Per-session energy threshold",
    notes: ["Endpointing runs locally on 16 kHz frames.", "Speech start cancels stale playback.", "No local VAD weights or raw audio storage."],
  } : speech && index === 2 ? {
    ...baseNode, sub: "Sarvam · Saaras STT", output: "Final English/Hindi/Hinglish transcript", boundary: "Bounded hosted STT call",
    notes: ["Completed utterances are sent to Sarvam with the selected language.", "No local Whisper model is required.", "Only final utterances are emitted."],
  } : speech && index === 5 ? {
    ...baseNode, sub: "Sarvam · Bulbul TTS", boundary: "Bounded hosted TTS call",
    notes: ["Synthesizes grounded tool responses with Sarvam.", "Python decodes PCM and sends ordered chunks.", "Cancelled responses discard stale audio."],
  } : speech && index === 7 ? {...baseNode, sub: "Sarvam · sarvam-105b"} : baseNode;
  function status(index: number) {
    if ([1, 2, 5].includes(index))
      return health
        ? health.models_ready
          ? speech ? "Configured" : "Models warm"
          : "Setup needed"
        : "Unknown";
    if (index === 7)
      return health
        ? health.provider_ready
          ? "Key configured"
          : "Key needed"
        : "Unknown";
    if (index === 0 || index === 4)
      return connected ? "Session active" : "Browser stage";
    return health ? "API connected" : "Unknown";
  }
  return (
    <aside className="engine-inspector operation-surface">
      <div className="detail-tab">
        <node.icon size={14} />
        Stage inspector
      </div>
      <div className="surface-padding">
        <span className={`pipeline-node-icon tone-${node.tone}`}>
          <node.icon size={22} />
        </span>
        <h2>{node.label}</h2>
        <p>{node.sub}</p>
        <Badge
          tone={
            [1, 2, 5].includes(index) && health && !health.models_ready
              ? "warning"
              : "neutral"
          }
          dot
        >
          {status(index)}
        </Badge>
        <h3>Execution boundary</h3>
        <p>{node.boundary}</p>
        <div className="engine-io">
          <div>
            <span>IN</span>
            <p>{node.input}</p>
          </div>
          <div>
            <span>OUT</span>
            <p>{node.output}</p>
          </div>
        </div>
        <h3>Implementation guarantees</h3>
        <ul className="engine-guarantees">
          {node.notes.map((note) => (
            <li key={note}>
              <Check size={13} />
              {note}
            </li>
          ))}
        </ul>
        {health?.model_error && [1, 2, 5].includes(index) && (
          <div className="engine-readiness-note">
            <Circle size={13} />
            <p>{health.model_error}</p>
          </div>
        )}
        <div className="inspector-scope">
          <LockKeyhole size={14} />
          <p>
            Stages show implemented boundaries and observed configuration.
            Connections are structural, not simulated traffic.
          </p>
        </div>
      </div>
    </aside>
  );
}
