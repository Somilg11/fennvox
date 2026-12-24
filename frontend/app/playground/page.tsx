"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  Box,
  ChartNoAxesCombined,
  ChevronRight,
  Circle,
  Code2,
  History,
  Headphones,
  Layers3,
  Mic,
  Radio,
  Search,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Ticket,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AnalyticsDashboard,
  type Analytics,
} from "@/components/analytics-dashboard";
import {
  EngineArchitecture,
  type EngineTab,
} from "@/components/engine-architecture";
import { SessionTrace, type TraceEvent } from "@/components/session-trace";
import { UsageDashboard } from "@/components/usage-dashboard";
import { PermissionsDashboard } from "@/components/permissions-dashboard";
import { Waveform } from "@/components/waveform";
import {
  AgentIsland,
  ThinkingLoader,
  TicketApproval,
  ToolCallCard,
} from "@/components/voice-ui";
import { VoiceOrb, VoiceCapture } from "@/components/voice-capture";
import { api, useVoice, type Health, type Transcript } from "@/lib/use-voice";
type View =
  | "playground"
  | "history"
  | "analytics"
  | "usage"
  | "permissions"
  | "architecture";
const viewLabels: Record<View, string> = {
  playground: "Voice playground",
  history: "Session history",
  analytics: "Analytics",
  usage: "Usage & metrics",
  permissions: "Permissions",
  architecture: "Engine architecture",
};
const viewDescriptions: Record<View, string> = {
  playground:
    "Report an issue, review the details, create a maintenance ticket.",
  history: "Review transcripts and outcomes from your local sessions.",
  analytics: "Conversation activity, inference timing and grounded outcomes.",
  usage: "Provider-reported tokens, audio units and per-turn usage records.",
  permissions:
    "Control tool access and review the approval rules enforced by the server.",
  architecture: "Local speech models. Async orchestration. Grounded actions.",
};
type SavedSession = {
  id: string;
  started: string;
  ended: string | null;
  provider: string;
  model: string;
};
type Asset = {
  asset_id: string;
  name: string;
  location: string;
  status: string;
};
const nav = [
  { id: "playground", label: "Voice playground", icon: AudioLines },
  { id: "history", label: "Session history", icon: History },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "usage", label: "Usage & metrics", icon: Activity },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
] as const;
const time = (at: string) =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function Empty({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof AudioLines;
  title: string;
  text: string;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={19} strokeWidth={1.5} />
      </div>
      <p>{title}</p>
      <span>{text}</span>
    </div>
  );
}
export default function Home() {
  const voice = useVoice();
  const [view, setView] = useState<View>("playground");
  const [architectureTab, setArchitectureTab] = useState<EngineTab>("topology");
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("view");
    if (!requested || !Object.hasOwn(viewLabels, requested)) return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    const timer = setTimeout(() => {
      setView(requested as View);
      if (tab && ["topology", "states", "protocol", "roadmap"].includes(tab))
        setArchitectureTab(tab as EngineTab);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const [health, setHealth] = useState<Health | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [traceEvents, setTraceEvents] = useState<TraceEvent[]>([]);
  const sessionRequest = useRef(0);
  const [savedTranscript, setSavedTranscript] = useState<Transcript[]>([]);
  const [text, setText] = useState("");
  const [assetSearch, setAssetSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) &&
        !target.isContentEditable
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [h, a] = await Promise.all([
          api<Health>("health"),
          api<Asset[]>("assets"),
        ]);
        if (!cancelled) {
          setHealth(h);
          setAssets(a);
          setBackendError(null);
        }
      } catch {
        if (!cancelled)
          setBackendError(
            "Backend offline. Run ./scripts/dev.sh to connect the local engine.",
          );
      }
    };
    void load();
    const interval = setInterval(load, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    if (view === "history")
      api<SavedSession[]>("sessions")
        .then(setSessions)
        .catch(() =>
          setBackendError("Could not load session history. Check the backend."),
        );
    if (view === "analytics")
      api<Analytics>("analytics")
        .then((value) => {
          setAnalytics(value);
          setAnalyticsError(null);
        })
        .catch((error: unknown) =>
          setAnalyticsError(
            error instanceof Error
              ? error.message
              : "Could not load analytics.",
          ),
        );
    const timer =
      view === "analytics"
        ? window.setInterval(() => {
            if (!document.hidden)
              api<Analytics>("analytics")
                .then((value) => {
                  setAnalytics(value);
                  setAnalyticsError(null);
                })
                .catch((error: unknown) =>
                  setAnalyticsError(
                    error instanceof Error
                      ? error.message
                      : "Could not refresh analytics.",
                  ),
                );
          }, 10000)
        : undefined;
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [view, voice.connected]);
  useEffect(() => {
    const transcript = transcriptEnd.current?.parentElement;
    transcript?.scrollTo({
      top: transcript.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [voice.transcript]);
  useEffect(() => {
    const timer = setTimeout(() => setConfirming(false), 0);
    return () => clearTimeout(timer);
  }, [voice.draft, voice.ticket, voice.error]);
  async function openSession(id: string) {
    setSelectedSession(id);
    setTraceEvents([]);
    setSavedTranscript([]);
    const request = ++sessionRequest.current;
    try {
      const detail = await api<{ events: TraceEvent[] }>(`sessions/${id}`);
      if (request !== sessionRequest.current) return;
      setTraceEvents(detail.events);
      setSavedTranscript(
        detail.events
          .filter((e) => e.kind === "transcript")
          .map((e) => ({
            role: String(e.data.role),
            text: String(e.data.text),
            at: e.at,
          })),
      );
    } catch {
      if (request === sessionRequest.current)
        setBackendError("Could not load this session.");
    }
  }
  const issueError =
    voice.error ||
    backendError ||
    (health && !health.ready
      ? !health.models_ready
        ? health.model_error ||
          "Local models are warming up. Voice capture becomes available when ready."
        : "Configure your provider key in .env, then restart the backend."
      : null);
  const latestTool = voice.tools.filter((t) => t.status !== "running");
  const filteredAssets = assets.filter((asset) =>
    `${asset.asset_id} ${asset.name} ${asset.location}`
      .toLowerCase()
      .includes(assetSearch.toLowerCase()),
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="fennvox home">
          <Image src="/logo.png" width={42} height={42} alt="Fennec fox logo" />
          <span>
            fennvox<span className="brand-dot">.</span>
          </span>
        </Link>
        <div className="sidebar-workspace">
          <span>Warehouse demo</span>
          <Badge>Local</Badge>
        </div>
        <label className="sidebar-search">
          <Search size={15} />
          <input
            ref={searchRef}
            value={assetSearch}
            onChange={(event) => {
              setAssetSearch(event.target.value);
              setView("playground");
            }}
            placeholder="Find equipment…"
            aria-label="Find equipment by name or asset ID"
          />
          <kbd>/</kbd>
        </label>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              aria-current={view === n.id ? "page" : undefined}
              onClick={() => setView(n.id)}
              className={`nav-item ${view === n.id ? "selected" : ""}`}
            >
              <n.icon size={17} />
              {n.label}
              {view === n.id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="nav-label second-label">DEVELOPER</div>
        <button
          className={`nav-item ${view === "architecture" ? "selected" : ""}`}
          onClick={() => setView("architecture")}
        >
          <Layers3 size={17} />
          Engine architecture
        </button>
        <div className="sidebar-bottom">
          <div className="local-indicator">
            <span className={health ? "dot green" : "dot"} />
            <span>
              {health ? "Local engine connected" : "Waiting for local engine"}
            </span>
          </div>
          <div className="privacy">
            <ShieldCheck size={14} />
            <span>
              Audio stays on your device
              <small>Transcripts sent to your LLM provider</small>
            </span>
          </div>
          <div className="profile">
            <div className="avatar">D</div>
            <div>
              Developer workspace<small>Self-hosted · v0.1.0</small>
            </div>
            <Code2 size={15} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{viewLabels[view]}</strong>
          </div>
          <div>
            <AgentIsland
              state={voice.state}
              connected={voice.connected}
              tools={voice.tools}
              onStop={voice.end}
            />
            <Badge tone={health ? "success" : "neutral"} dot>
              {health ? "Engine online" : "Engine offline"}
            </Badge>
            <span className="synthetic">
              <Box size={13} /> Synthetic environment
            </span>
          </div>
        </header>
        <main className="playground-main">
          <div className="page-heading">
            <div>
              <h1>{viewLabels[view]}</h1>
              <p>{viewDescriptions[view]}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowHelp(!showHelp)}
            >
              <BookOpen size={14} /> Demo guide
            </Button>
          </div>
          {showHelp && (
            <Card className="guide">
              <button
                aria-label="Close guide"
                onClick={() => setShowHelp(false)}
              >
                <X size={16} />
              </button>
              <strong>Try a warehouse maintenance call</strong>
              <Link className="orb-preview-link" href="/playground/orb-preview">
                Preview all four orb states <ArrowUpRight size={12} />
              </Link>
              <p>
                Use headphones. Start a call and say: “Conveyor 04 is making a
                grinding noise. This is high urgency.” Interrupt the reply with
                a correction. Review the draft, then say “confirm ticket” or use
                the confirmation button.
              </p>
              <p>
                Only synthetic equipment is available. No microphone audio is
                saved. Reconnect starts a fresh session.
              </p>
            </Card>
          )}
          {issueError && view === "playground" && (
            <div className="notice" role="alert">
              <Circle size={14} />
              <span>{issueError}</span>
              <button
                aria-label="Show setup guide"
                onClick={() => setShowHelp(true)}
              >
                View guide <ArrowRight size={12} />
              </button>
            </div>
          )}
          {view === "playground" && (
            <>
              <div className="workspace-facts">
                <div>
                  <span
                    className={`dot ${health?.provider_ready ? "green" : ""}`}
                  />
                  <span>Provider</span>
                  <strong>{health?.provider || "Not connected"}</strong>
                  <code>{health?.model || "Not configured"}</code>
                </div>
                <div>
                  <Headphones size={14} />
                  <span>Speech models</span>
                  <strong>
                    {health?.models_ready ? "Ready" : "Setup needed"}
                  </strong>
                </div>
                <div>
                  <ShieldCheck size={14} />
                  <span>Audio retention</span>
                  <strong>Off</strong>
                </div>
                <div>
                  <Box size={14} />
                  <span>Equipment</span>
                  <strong>{assets.length} records</strong>
                </div>
              </div>
              <div className="playground-grid">
                <div className="conversation-column">
                  <Card className="voice-card">
                    <div className="panel-heading">
                      <div className="section-label">
                        <Radio size={15} />
                        <span>Voice session</span>
                      </div>
                      <Badge
                        className="connection-status"
                        size="md"
                        tone={voice.connected ? "success" : "neutral"}
                        dot
                        live={voice.connected}
                      >
                        {voice.connected ? "Connected" : "Not connected"}
                      </Badge>
                    </div>
                    <div className="voice-stage">
                      <VoiceOrb
                        input={voice.analyser}
                        output={voice.outputAnalyser}
                        active={voice.connected}
                        state={voice.state}
                        onPress={voice.connected ? voice.end : voice.start}
                        disabled={
                          voice.state === "connecting" ||
                          (!voice.connected && !health?.ready)
                        }
                      />
                      <Waveform
                        input={voice.analyser}
                        output={voice.outputAnalyser}
                        active={voice.connected}
                      />
                      <div className="wave-axis">
                        <span>MIC INPUT / AGENT OUTPUT</span>
                        <span>16 kHz · PCM16</span>
                      </div>
                    </div>
                    <VoiceCapture
                      connected={voice.connected}
                      muted={voice.muted}
                      state={voice.state}
                      ready={health?.ready ?? false}
                      onStart={voice.start}
                      onEnd={voice.end}
                      onMute={voice.toggleMute}
                    />
                    <div className="pipeline-strip">
                      <span>
                        <span className="dot amber" />
                        Silero VAD
                      </span>
                      <ChevronRight />
                      <span>Whisper</span>
                      <ChevronRight />
                      <span className="provider-name">
                        {health?.provider || "LLM"}
                      </span>
                      <ChevronRight />
                      <span>Piper TTS</span>
                      <Badge>LOCAL AUDIO</Badge>
                    </div>
                  </Card>
                  <Card className="transcript-card">
                    <div className="panel-heading">
                      <div className="section-label">
                        <AlignText />
                        <span>Conversation</span>
                      </div>
                      <div className="transcript-meta">
                        <span className="dot" /> Final utterances only{" "}
                        <Badge>{voice.transcript.length}</Badge>
                      </div>
                    </div>
                    <div
                      className="transcript-body"
                      role="log"
                      aria-label="Conversation transcript"
                    >
                      {voice.transcript.length === 0 ? (
                        <Empty
                          icon={AudioLines}
                          title="No messages yet"
                          text="Start a call to see the conversation here."
                        />
                      ) : (
                        voice.transcript.map((t, i) => (
                          <div key={i} className={`transcript-entry ${t.role}`}>
                            <div className="speaker-icon">
                              {t.role === "user" ? (
                                <Mic size={13} />
                              ) : (
                                <Image
                                  src="/logo.png"
                                  alt=""
                                  width={24}
                                  height={24}
                                />
                              )}
                            </div>
                            <div>
                              <div className="speaker-name">
                                {t.role === "user" ? "You" : "fennvox"}
                                <time>{time(t.at)}</time>
                              </div>
                              <p>{t.text}</p>
                            </div>
                          </div>
                        ))
                      )}
                      {["transcribing", "thinking"].includes(voice.state) && (
                        <ThinkingLoader state={voice.state} />
                      )}
                      <div ref={transcriptEnd} />
                    </div>
                    <form
                      className="text-input"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (text.trim()) {
                          voice.text(text.trim());
                          setText("");
                        }
                      }}
                    >
                      <input
                        aria-label="Send a text turn"
                        placeholder="Or type a message to test the same pipeline…"
                        maxLength={1000}
                        disabled={!voice.connected}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={!voice.connected || !text.trim()}
                        aria-label="Send message"
                      >
                        <ArrowRight size={16} />
                      </Button>
                    </form>
                  </Card>
                </div>
                <aside className="operations-column">
                  <Card className="ticket-card">
                    <div className="panel-heading">
                      <div className="section-label">
                        <Ticket size={15} />
                        <span>Maintenance ticket</span>
                      </div>
                      <Badge>
                        {voice.ticket
                          ? "CREATED"
                          : voice.draft
                            ? "DRAFT"
                            : "NO DRAFT"}
                      </Badge>
                    </div>
                    {voice.draft ? (
                      <TicketApproval
                        draft={voice.draft}
                        ticket={voice.ticket}
                        pending={confirming}
                        connected={voice.connected}
                        onApprove={() => {
                          setConfirming(true);
                          voice.confirm();
                        }}
                        onEdit={() =>
                          voice.text(
                            "I want to change the draft. Please ask what needs changing.",
                          )
                        }
                      />
                    ) : (
                      <Empty
                        icon={Ticket}
                        title="No ticket proposed"
                        text="Describe an issue. Review the proposed ticket here before creating it."
                      />
                    )}
                    <div className="card-footnote">
                      <ShieldCheck size={12} /> Nothing is created without
                      confirmation
                    </div>
                  </Card>
                  <Card className="tools-card">
                    <div className="panel-heading">
                      <div className="section-label">
                        <Wrench size={14} />
                        <span>Tool activity</span>
                      </div>
                      <span className="tiny-count">
                        {latestTool.length} executed
                      </span>
                    </div>
                    {voice.tools.length ? (
                      <div className="tool-list">
                        {voice.tools.slice(-6).map((tool, i) => (
                          <ToolCallCard key={tool.call_id || i} tool={tool} />
                        ))}
                      </div>
                    ) : (
                      <Empty
                        icon={Terminal}
                        title="No tool calls yet"
                        text="Equipment lookups and ticket operations appear here."
                      />
                    )}
                  </Card>
                  <Card className="session-card">
                    <div className="section-label">
                      <Activity size={14} />
                      <span>Configuration</span>
                    </div>
                    <dl>
                      <div>
                        <dt>Local voice models</dt>
                        <dd>
                          {health?.models_ready
                            ? "Warm and ready"
                            : "Setup needed"}
                        </dd>
                      </div>
                      <div>
                        <dt>Provider credentials</dt>
                        <dd>
                          {health?.provider_ready
                            ? "Configured"
                            : "Not configured"}
                        </dd>
                      </div>
                      <div>
                        <dt>Provider</dt>
                        <dd className="capitalize">
                          {health?.provider || "Not connected"}
                        </dd>
                      </div>
                      <div>
                        <dt>Model</dt>
                        <dd>{health?.model || "Not configured"}</dd>
                      </div>
                      <div>
                        <dt>End-of-turn silence</dt>
                        <dd>{health ? `${health.silence_ms} ms` : "N/A"}</dd>
                      </div>
                      <div>
                        <dt>Last first-audio latency</dt>
                        <dd className="amber-text">
                          {voice.latency === null
                            ? "No measurement"
                            : `${voice.latency} ms`}
                        </dd>
                      </div>
                      <div>
                        <dt>Raw audio retention</dt>
                        <dd>Disabled</dd>
                      </div>
                    </dl>
                    {voice.sessionId && (
                      <code className="session-id">
                        {voice.sessionId.slice(0, 8)}
                      </code>
                    )}
                  </Card>
                </aside>
              </div>
              <div className="assets-section">
                <div className="assets-heading">
                  <div>
                    <Box size={15} />
                    <h3>On the warehouse floor</h3>
                    <Badge>SYNTHETIC ASSETS</Badge>
                  </div>
                  <span>
                    {assetSearch
                      ? `${filteredAssets.length} of ${assets.length} records`
                      : `${assets.length} equipment records`}
                  </span>
                </div>
                <div className="asset-grid">
                  {assets.length > 0 && filteredAssets.length === 0 && (
                    <div className="asset-search-empty">
                      <Search size={17} />
                      <span>No equipment matches “{assetSearch}”.</span>
                      <button onClick={() => setAssetSearch("")}>
                        Clear search
                      </button>
                    </div>
                  )}
                  {assets.length
                    ? assets
                        .filter((asset) =>
                          `${asset.asset_id} ${asset.name} ${asset.location}`
                            .toLowerCase()
                            .includes(assetSearch.toLowerCase()),
                        )
                        .map((asset, i) => (
                          <button
                            key={asset.asset_id}
                            className="asset-card"
                            onClick={() => {
                              setShowHelp(true);
                              setText(`I need help with ${asset.name}.`);
                            }}
                          >
                            <div className="asset-art">
                              {i % 2 === 0 ? (
                                <Layers3 size={24} strokeWidth={1} />
                              ) : (
                                <Wrench size={24} strokeWidth={1} />
                              )}
                            </div>
                            <div>
                              <code>{asset.asset_id}</code>
                              <h4>{asset.name}</h4>
                              <p>{asset.location}</p>
                            </div>
                            <ChevronRight size={13} />
                          </button>
                        ))
                    : Array.from({ length: 4 }, (_, i) => (
                        <div className="asset-card skeleton" key={i}>
                          <div />
                          <span>Connect backend to load assets</span>
                        </div>
                      ))}
                </div>
              </div>
            </>
          )}
          {view === "history" && (
            <div className="history-workspace">
              <div className="history-grid">
                <Card>
                  <div className="panel-heading">
                    <span className="section-label">LOCAL SESSIONS</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        api<SavedSession[]>("sessions")
                          .then(setSessions)
                          .catch(() => setBackendError("History unavailable"))
                      }
                    >
                      <RotateCcw size={13} />
                      Refresh
                    </Button>
                  </div>
                  {sessions.length ? (
                    sessions.map((s) => (
                      <button
                        key={s.id}
                        className={`session-row ${selectedSession === s.id ? "selected" : ""}`}
                        onClick={() => openSession(s.id)}
                      >
                        <div>
                          <strong>
                            {new Date(s.started).toLocaleString()}
                          </strong>
                          <small>
                            {s.provider} · {s.id.slice(0, 8)}
                          </small>
                        </div>
                        <Badge>{s.ended ? "Ended" : "Open"}</Badge>
                        <ChevronRight size={14} />
                      </button>
                    ))
                  ) : (
                    <Empty
                      icon={History}
                      title="No sessions yet"
                      text="Completed calls appear here with persisted transcripts."
                    />
                  )}
                </Card>
                <Card>
                  <div className="panel-heading">
                    <span className="section-label">SAVED TRANSCRIPT</span>
                    <Badge>
                      {selectedSession?.slice(0, 8) || "SELECT SESSION"}
                    </Badge>
                  </div>
                  <div className="saved-transcript">
                    {savedTranscript.length ? (
                      savedTranscript.map((t, i) => (
                        <div key={i} className="saved-entry">
                          <strong>
                            {t.role === "user" ? "You" : "fennvox"}
                          </strong>
                          <time>{time(t.at)}</time>
                          <p>{t.text}</p>
                        </div>
                      ))
                    ) : (
                      <Empty
                        icon={BookOpen}
                        title="Review a conversation"
                        text="Select a session to see its final transcript."
                      />
                    )}
                  </div>
                </Card>
              </div>
            </div>
          )}
          {view === "history" && (
            <SessionTrace events={traceEvents} sessionId={selectedSession} />
          )}
          {view === "analytics" && (
            <AnalyticsDashboard
              data={analytics}
              error={analyticsError}
              onRetry={() =>
                api<Analytics>("analytics")
                  .then((value) => {
                    setAnalytics(value);
                    setAnalyticsError(null);
                  })
                  .catch((error: unknown) =>
                    setAnalyticsError(
                      error instanceof Error
                        ? error.message
                        : "Analytics unavailable.",
                    ),
                  )
              }
              onNavigate={setView}
              runtime={{
                state: voice.state,
                connected: voice.connected,
                hasDraft: !!voice.draft,
                verified: voice.tools.some(
                  (tool) =>
                    tool.name === "lookup_equipment" &&
                    tool.status === "success",
                ),
                ticket: voice.ticket,
              }}
              onOpenPlayground={() => setView("playground")}
            />
          )}
          {view === "usage" && <UsageDashboard />}
          {view === "permissions" && <PermissionsDashboard />}
          {view === "architecture" && (
            <EngineArchitecture
              initialTab={architectureTab}
              health={health}
              state={voice.state}
              connected={voice.connected}
              onOpenPlayground={() => setView("playground")}
            />
          )}
          <footer>
            <span>
              <Image src="/logo.png" alt="" width={19} height={19} />
              fennvox <span className="footer-separator">/</span> Local
              workspace
            </span>
            <span>
              <ShieldCheck size={12} /> Local audio inference{" "}
              <span className="footer-separator">·</span> Synthetic data only
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
function AlignText() {
  return (
    <div className="align-text">
      <span />
      <span />
      <span />
    </div>
  );
}
