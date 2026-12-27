"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  Box,
  ChartNoAxesCombined,
  ChevronRight,
  Code2,
  History,
  Headphones,
  Menu,
  Layers3,
  Mic,
  MessageSquare,
  Send,
  Radio,
  Search,
  LayoutDashboard,
  ShieldCheck,
  Ticket,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FennMascot, MascotPeek, type MascotExpression } from "@/components/ui/fenn-mascot";
import { Badge } from "@/components/ui/badge";
import {
  AnalyticsDashboard,
  type Analytics,
} from "@/components/analytics-dashboard";
import {
  EngineArchitecture,
  type EngineTab,
} from "@/components/engine-architecture";
import { SessionHistory } from "@/components/session-history";
import { OperationsOverview } from "@/components/operations-overview";
import { ViewBoundary } from "@/components/view-boundary";
import { AgentAssets, type AgentAsset, type AgentCatalog } from "@/components/agent-assets";
import { UsageDashboard } from "@/components/usage-dashboard";
import { PermissionsDashboard } from "@/components/permissions-dashboard";
import { Select } from "@/components/ui/select";
import { languageOptions } from "@/lib/voice-language.mjs";
import { Waveform } from "@/components/waveform";
import {
  AgentIsland,
  ThinkingLoader,
  TicketApproval,
  ToolCallCard,
} from "@/components/voice-ui";
import { VoiceOrb, VoiceCapture } from "@/components/voice-capture";
import { api, useVoice, type Health } from "@/lib/use-voice";
type View =
  | "overview"
  | "assets"
  | "playground"
  | "history"
  | "analytics"
  | "usage"
  | "permissions"
  | "architecture";
const viewLabels: Record<View, string> = {
  overview: "Operations overview",
  assets: "Agent assets",
  playground: "Voice playground",
  history: "Session history",
  analytics: "Analytics",
  usage: "Usage & metrics",
  permissions: "Permissions",
  architecture: "Engine architecture",
};
const viewDescriptions: Record<View, string> = {
  overview: "From spoken reports to verified incidents and shift handover.",
  assets: "Create and review reusable conversational contexts with Groq.",
  playground:
    "Select an agent asset, choose a language and start a conversation.",
  history: "Review transcripts and outcomes from your local sessions.",
  analytics: "Conversation activity, inference timing and grounded outcomes.",
  usage: "Provider-reported tokens, audio units and per-turn usage records.",
  permissions:
    "Control tool access and review the approval rules enforced by the server.",
  architecture: "Speech and language models, async orchestration, grounded actions.",
};
// Every page has a different low-key, decorative peek. Critical states still
// use the explicit labelled empty-state component.
const pagePeek: Record<View, {expression: MascotExpression; side: "left" | "right"; delay: number}> = {
  overview: {expression:"welcome",side:"right",delay:0.8},
  assets: {expression:"working",side:"left",delay:1.5},
  playground: {expression:"ready",side:"right",delay:1.1},
  history: {expression:"searching",side:"left",delay:2.0},
  analytics: {expression:"working",side:"right",delay:1.7},
  usage: {expression:"update",side:"left",delay:1.3},
  permissions: {expression:"locked",side:"right",delay:0.9},
  architecture: {expression:"working",side:"left",delay:1.8},
};
type Asset = {
  asset_id: string;
  name: string;
  location: string;
  status: string;
};
const nav = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "assets", label: "Agent assets", icon: Box },
  { id: "playground", label: "Voice playground", icon: AudioLines },
  { id: "history", label: "Session history", icon: History },
  { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { id: "usage", label: "Usage & metrics", icon: Activity },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
] as const;
const time = (at: string) =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function Empty({
  title,
  text,
  expression = "no-results",
}: {
  title: string;
  text: string;
  expression?: MascotExpression;
}) {
  return (
    <div className="empty">
      <FennMascot size={53} expression={expression}/>
      <p>{title}</p>
      <span>{text}</span>
    </div>
  );
}
export default function Home() {
  const voice = useVoice();
  const [view, showView] = useState<View>("overview");
  const [architectureTab, setArchitectureTab] = useState<EngineTab>("topology");
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeNavRef = useRef<HTMLButtonElement>(null);
  // Each view has its own address, so reload, Back and shared links return to it.
  const setView = useCallback((next: View) => {
    showView(next);
    setNavOpen(false);
    const url = `/playground?view=${next}`;
    if (window.location.pathname + window.location.search !== url)
      window.history.pushState(null, "", url);
  }, []);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("view") || "overview";
      const tab = params.get("tab");
      if (tab && ["topology", "states", "protocol", "roadmap"].includes(tab))
        setArchitectureTab(tab as EngineTab);
      if (Object.hasOwn(viewLabels, requested)) showView(requested as View);
      setNavOpen(false);
    };
    const timer = setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  useEffect(() => {
    if (!navOpen) return;
    const menu = menuRef.current;
    closeNavRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    // Rotating or resizing to the desktop layout must not leave the page inert.
    const desktop = window.matchMedia("(min-width: 961px)");
    const leave = () => setNavOpen(false);
    document.addEventListener("keydown", escape);
    desktop.addEventListener("change", leave);
    return () => {
      document.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", leave);
      menu?.focus();
    };
  }, [navOpen]);
  const [health, setHealth] = useState<Health | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const engineOnline = health !== null;
  const [agentAssets,setAgentAssets] = useState<AgentAsset[]>([]);
  const [catalogRevision,setCatalogRevision] = useState(0);
  useEffect(()=>{
    let active=true;
    api<AgentCatalog>("agent-assets").then(data=>{if(active)setAgentAssets(data.assets)}).catch(()=>{});
    return ()=>{active=false};
  // Also reload once the engine becomes reachable, so a late start still lists every agent.
  },[catalogRevision, engineOnline]);
  const selectedAgent=agentAssets.find(asset=>asset.id===voice.agentAssetId);
  const maintenance=voice.agentAssetId==="warehouse";
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [assetSearch, setAssetSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);
  const starterPrompts = maintenance
    ? ["Conveyor CV-04 is making a grinding noise.", "Are there existing tickets for AC-07?"]
    : ["What can you help me with?", "What details should I provide?"];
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
        if (!cancelled) {
          setHealth(null);
          setBackendError(
            "Backend offline. Run ./scripts/dev.sh to connect the local engine.",
          );
        }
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
    // Turn metrics end every turn, including one where policy blocked the ticket.
  }, [voice.draft, voice.ticket, voice.error, voice.turnMetrics, voice.connected]);
  const issueError =
    voice.error ||
    backendError ||
    (health && !health.ready
      ? !health.models_ready
        ? health.model_error ||
          "Speech services are not ready. Check the server configuration."
        : "Configure your provider key in .env, then restart the backend."
      : null);
  const latestTool = voice.tools.filter((t) => t.status !== "running");
  const filteredAssets = assets.filter((asset) =>
    `${asset.asset_id} ${asset.name} ${asset.location}`
      .toLowerCase()
      .includes(assetSearch.toLowerCase()),
  );
  return (
    <div className="app-shell" data-nav-open={navOpen}>
      <div className="nav-scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />
      <aside id="workspace-nav" className="sidebar" aria-label="Workspace navigation">
        <button ref={closeNavRef} type="button" className="nav-close" aria-label="Close navigation" onClick={() => setNavOpen(false)}>
          <X size={20} />
        </button>
        <Link className="brand" href="/" aria-label="fennvox home">
          <Image src="/brand/fennvox-mark.png" unoptimized width={42} height={42} alt="Fennec fox logo" />
          <span>
            fennvox<span className="brand-dot">.</span>
          </span>
        </Link>
        <div className="sidebar-workspace">
          <span>Agent workspace</span>
          <Badge>Local</Badge>
        </div>
        <label className="sidebar-search">
          <Search size={15} />
          <input
            ref={searchRef}
            value={assetSearch}
            onChange={(event) => {
              setAssetSearch(event.target.value);
              // Typing must keep focus here, so it switches view without closing the drawer.
              showView("playground");
              voice.setAgentAsset("warehouse");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") setView("playground");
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
              onClick={() => { if (n.id === "history") setSelectedSession(null); setView(n.id); }}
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
              {health?.speech_backend === "sarvam" ? "Audio processed by Sarvam" : "Speech processed locally"}
              <small>{health?.speech_backend === "sarvam" ? "Speech and transcripts sent to Sarvam. No local raw-audio storage." : "Transcripts sent to your LLM provider"}</small>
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
      <div className="main-shell" inert={navOpen}>
        <header className="topbar" data-in-session={voice.connected}>
          <div>
            <button ref={menuRef} type="button" className="nav-menu" aria-label="Open navigation" aria-expanded={navOpen} aria-controls="workspace-nav" onClick={() => setNavOpen(true)}>
              <Menu size={20} />
            </button>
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
        <main className="playground-main" ref={mainRef}>
          <div className="page-heading">
            <div>
              <h1>{viewLabels[view]}</h1>
              <p>{viewDescriptions[view]}</p>
            </div>
            <div className="page-heading-actions">
              <span className="mascot-anchor workspace-guide-anchor">
                <MascotPeek key={view} {...pagePeek[view]}/>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowHelp(!showHelp)}
              >
                <BookOpen size={14} /> Demo guide
              </Button>
              </span>
            </div>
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
              <FennMascot size={33} expression={backendError?"offline":"alert"}/>
              <span>{issueError}</span>
              <button
                aria-label="Show setup guide"
                onClick={() => setShowHelp(true)}
              >
                View guide <ArrowRight size={12} />
              </button>
            </div>
          )}
          <ViewBoundary key={view} name={viewLabels[view]}>
          {view === "playground" && (
            <>
              <div className="workspace-facts playground-facts">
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
                    {health?.speech_backend === "sarvam" ? "Sarvam cloud" : health?.models_ready ? "Ready" : "Setup needed"}
                  </strong>
                </div>
                <div>
                  <ShieldCheck size={14} />
                  <span>Audio retention</span>
                  <strong>Off</strong>
                </div>
                <div>
                  <Box size={14} />
                  <span>{maintenance?"Equipment":"Agent context"}</span>
                  <strong>{maintenance?`${assets.length} records`:selectedAgent?.name || "Selected asset"}</strong>
                </div>
              </div>
              <div className="agent-selection">
                <div className="agent-selection-copy"><span className="agent-selection-icon"><Box size={18}/></span><div><span className="section-label">Active agent asset</span><p>{selectedAgent?.purpose || "Use verified warehouse records, or select one of your own agent contexts."}</p></div></div>
                <Select aria-label="Agent asset" value={voice.agentAssetId} options={agentAssets.length?agentAssets.map(asset=>({value:asset.id,label:asset.name})):[{value:"warehouse",label:"Warehouse maintenance"}]} onValueChange={id=>{voice.setAgentAsset(id);setText("");}} disabled={voice.connected||voice.state==="connecting"}/>
                <Button variant="ghost" size="sm" onClick={()=>setView("assets")}>Manage assets <ArrowRight size={13}/></Button>
              </div>
              <div className="playground-grid agent-playground-grid">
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
                    <div className="session-language-row">
                      <label id="session-language-label">Conversation language</label>
                      <Select aria-label="Conversation language" value={voice.language || health?.language || "en-IN"} onValueChange={voice.setLanguage} options={languageOptions(health)} disabled={voice.connected || voice.state === "connecting"} />
                      <small>{voice.connected ? "Fixed for this call" : health?.speech_backend === "sarvam" ? "Sarvam speech · change before starting" : "Local speech · English"}</small>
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
                      microphoneEnabled={voice.inputMode === "voice"}
                    />
                    <div className="connection-options">
                      {!voice.connected && <Button variant="ghost" size="sm" disabled={!health?.ready || voice.state === "connecting"} onClick={voice.startText}>Start text session (no microphone)</Button>}
                      <small role="status">{voice.connected ? voice.inputMode === "text" ? "Text session · real provider and audio replies" : "Microphone session" : voice.state === "connecting" ? voice.connectionStage : "No microphone required."}</small>
                    </div>
                    <div className="pipeline-strip">
                      <span>
                        <span className="dot amber" />
                        {health?.speech_backend === "sarvam" ? "Speech endpointing" : "Silero VAD"}
                      </span>
                      <ChevronRight />
                      <span>{health?.speech_backend === "sarvam" ? health.stt_model || "Saaras" : "Whisper"}</span>
                      <ChevronRight />
                      <span className="provider-name">
                        {health?.provider || "LLM"}
                      </span>
                      <ChevronRight />
                      <span>{health?.speech_backend === "sarvam" ? health.tts_model || "Bulbul" : "Piper TTS"}</span>
                      <Badge>{health?.speech_backend === "sarvam" ? "SARVAM SPEECH" : "LOCAL AUDIO"}</Badge>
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
                        <div className="conversation-empty">
                          <FennMascot size={78} expression={backendError?"offline":!health?"loading":!health.ready?"offline":voice.connected?"working":"welcome"}/>
                          <h3>{backendError ? "Engine offline" : voice.connected ? "You're connected. Say hello." : "Start a conversation"}</h3>
                          <p>{backendError ? "Reconnect the local engine, then start a session." : voice.connected ? "Speak or send a message below. The transcript and agent activity will appear here in real time." : "Choose voice or text mode to try your selected agent. Nothing is sent until you start a session."}</p>
                          <div className="conversation-suggestions">
                            <small>TRY A PROMPT</small>
                            {starterPrompts.map(prompt => (
                              <button type="button" key={prompt} onClick={() => {setText(prompt); composerRef.current?.focus();}}>
                                <MessageSquare size={13}/><span>{prompt}</span><ArrowRight size={13}/>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        voice.transcript.map((t, i) => (
                          <div key={i} className={`transcript-entry ${t.role}`}>
                            <div className="speaker-icon">
                              {t.role === "user" ? (
                                <Mic size={13} />
                              ) : (
                                <Image
                                  src="/brand/fennvox-mark.png" unoptimized
                                  alt=""
                                  width={24}
                                  height={24}
                                />
                              )}
                            </div>
                            <div>
                              <div className="speaker-name">
                                {t.role === "user" ? "You" : selectedAgent?.name || "fennvox"}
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
                    <div className="conversation-composer">
                    <form
                      className="text-input"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (voice.connected && text.trim()) {
                          voice.text(text.trim());
                          setText("");
                        }
                      }}
                    >
                      <input
                        ref={composerRef}
                        aria-label="Send a text turn"
                        placeholder="Write a message…"
                        maxLength={1000}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={!voice.connected || !text.trim()}
                        aria-label="Send message"
                        type="submit"
                      >
                        <Send size={15} />
                      </Button>
                    </form>
                    <div className="composer-hint"><span>{voice.connected ? "Messages use the active session." : "Start a voice or text session to send."}</span><span>{text.length}/1000</span></div>
                    </div>
                  </Card>
                </div>
                <aside className="operations-column">
                  <div className="playground-details-heading"><div><h2>Session details</h2><p>Review actions, tool results and engine information.</p></div><Badge tone={voice.connected?"success":"neutral"} dot>{voice.connected?"Live session":"Awaiting session"}</Badge></div>
                  {maintenance ? <Card className="ticket-card">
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
                        title="No ticket yet"
                        text="Report an equipment issue. Your proposed ticket will appear here for review."
                      />
                    )}
                    <div className="card-footnote">
                      <ShieldCheck size={12} /> Nothing is created without
                      confirmation
                    </div>
                  </Card> : <Card className="ticket-card agent-context-card">
                    <div className="panel-heading"><div className="section-label"><Box size={14}/>Agent context</div><Badge>Q&A ONLY</Badge></div>
                    <div className="agent-context-summary"><h3>{selectedAgent?.name || "Selected asset"}</h3><p>{selectedAgent?.role}</p><p>{selectedAgent?.knowledge.length || 0} reviewed knowledge entries</p><small>Context-guided answers. No ticket, booking or external action is available.</small></div>
                  </Card>}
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
                        expression={maintenance?"no-results":"locked"}
                        title={maintenance?"No tool calls yet":"No tools assigned"}
                        text={maintenance?"Equipment lookups and ticket operations appear here as the agent works.":"This agent is context-guided Q&A only, with no warehouse or external actions."}
                      />
                    )}
                  </Card>
                  <Card className="session-card">
                    <div className="panel-heading">
                      <div className="section-label"><Activity size={14} /><span>Configuration</span></div>
                      <Badge tone={health?.ready?"success":"neutral"}>{health?.ready?"READY":"NOT READY"}</Badge>
                    </div>
                    <dl>
                      <div>
                        <dt>{health?.speech_backend === "sarvam" ? "Sarvam speech services" : "Local voice models"}</dt>
                        <dd>
                          {health?.models_ready
                            ? health?.speech_backend === "sarvam" ? "Configured (cloud)" : "Warm and ready"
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
                      {voice.turnMetrics && <div className="session-turn-metrics"><dt>Last turn stages</dt><dd>{([['STT', voice.turnMetrics.stt_ms], ['LLM', voice.turnMetrics.llm_ms], ['TTS', voice.turnMetrics.tts_ms]] as const).map(([label, ms]) => <span key={label}>{label}: {ms === undefined ? "Not measured" : `${Math.round(ms)} ms`} </span>)}</dd></div>}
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
              {maintenance&&<div className="assets-section">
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
                      <FennMascot size={48} expression="no-results"/>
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
              </div>}
            </>
          )}
          {view === "assets" && <AgentAssets activeSessionAssetId={voice.connected||voice.state==="connecting"?voice.agentAssetId:null} onChanged={(deletedId)=>{
            if(deletedId===voice.agentAssetId){voice.setAgentAsset("warehouse");setText("");}
            setCatalogRevision(v=>v+1);
          }} onUse={(id)=>{
            if(voice.connected||voice.state==="connecting"){setBackendError("End the active conversation before changing the agent.");return;}
            voice.setAgentAsset(id);setCatalogRevision(v=>v+1);setText("");setView("playground");
          }}/>}
          {view === "overview" && (
            <OperationsOverview
              onStartVoice={(assetId) => {
                voice.setAgentAsset("warehouse");
                setText(assetId ? `I need help with ${assetId}.` : "");
                setView("playground");
              }}
              onOpenSession={(id) => {
                setSelectedSession(id);
                setView("history");
              }}
              onPermissions={() => setView("permissions")}
            />
          )}
          {view === "history" && <SessionHistory key={selectedSession || "history"} initialSessionId={selectedSession} />}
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
          </ViewBoundary>
          <footer>
            <span>
              <Image src="/brand/fennvox-mark.png" unoptimized alt="" width={19} height={19} />
              fennvox <span className="footer-separator">/</span> Local
              workspace
            </span>
            <span>
              <ShieldCheck size={12} /> {health?.speech_backend === "sarvam" ? "Sarvam cloud speech" : "Local audio inference"}{" "}
              <span className="footer-separator">·</span> Reviewed local context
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
