"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  ChevronRight,
  Circle,
  LockKeyhole,
  Radio,
  X,
  ShieldCheck,
} from "lucide-react";
import { LandingRecords } from "./landing-records";
import { LandingTeaser } from "./landing-teaser";
import { LandingShowcase, LandingCapabilities } from "./landing-showcase";
import { attachLandingMotion } from "@/lib/landing-motion";
import { LandingOrb } from "./landing-orb";
import { VoiceOrb, VoiceCapture } from "@/components/voice-capture";
import { TicketApproval, ToolCallCard } from "@/components/voice-ui";
import { EngineStageInspector } from "@/components/engine-architecture";
import { StageDialog } from "@/components/ui/stage-dialog";
import { ArchitectureGraph } from "@/components/architecture-graph";
import { StateInvestigation } from "@/components/state-investigation";
import { AudioContract } from "@/components/audio-contract";
import { ArchitectureRoadmap } from "@/components/architecture-roadmap";
import { AnalyticsDashboard } from "@/components/analytics-dashboard";
import { UsageDashboard } from "@/components/usage-dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/affect-button";
import { useRemote } from "@/components/operations-data";
import {
  LANDING_SAMPLE_ANALYTICS,
  LANDING_SAMPLE_USAGE,
} from "@/lib/landing-sample-data";
import { useVoice, type Health } from "@/lib/use-voice";
export function LandingExperience() {
  const router = useRouter();
  const page = useRef<HTMLDivElement>(null);
  useEffect(
    () => (page.current ? attachLandingMotion(page.current) : undefined),
    [],
  );
  const voice = useVoice();
  const health = useRemote<Health>("health");
  const [mode, setMode] = useState<"preview" | "live">("preview");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [inspectedStage, setInspectedStage] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setPending(false), 0);
    return () => clearTimeout(timer);
  }, [voice.draft, voice.ticket, voice.error]);
  useEffect(() => {
    if (voice.state !== "listening") return;
    const timer = setTimeout(() => setPending(false), 0);
    return () => clearTimeout(timer);
  }, [voice.state]);
  function openWorkspace() {
    voice.end();
    router.push("/playground");
  }
  const runtime = {
    state: voice.state,
    connected: voice.connected,
    hasDraft: !!voice.draft,
    verified: voice.tools.some(
      (tool) => tool.name === "lookup_equipment" && tool.status === "success",
    ),
    ticket: voice.ticket,
  };
  return (
    <div ref={page} className="product-landing landing-composed">
      <div className="landing-reading-progress" aria-hidden="true" />
      <a className="skip-link" href="#product-content">
        Skip to content
      </a>
      <header className="product-header">
        <Link href="/" className="product-brand" aria-label="fennvox home">
          <Image src="/logo.png" alt="" width={30} height={30} priority />
          <span>
            fennvox<span>.</span>
          </span>
        </Link>
        <Button
          variant="secondary"
          size="sm"
          iconRight={<ArrowRight size={13} />}
          onClick={openWorkspace}
        >
          Open playground
        </Button>
      </header>
      <main id="product-content">
        <section
          id="voice"
          className="product-hero product-container"
          data-voice-mode={mode}
        >
          <div className="product-hero-copy">
            <div className="product-eyebrow">
              <Radio size={12} />
              REAL-TIME CONVERSATIONAL VOICE ENGINE
            </div>
            <h1>
              Real-time voice.
              <br />
              Inspectable actions<span>.</span>
            </h1>
            <p>
              Capture speech, detect turns, transcribe locally and act through
              typed tools. Interrupt the response. Review the evidence. Confirm
              the maintenance ticket.
            </p>
            <div className="product-hero-actions">
              <Button
                size="md"
                iconRight={<ArrowRight size={14} />}
                loading={voice.state === "connecting"}
                onClick={() => {
                  if (voice.connected) {
                    voice.end();
                    setMode("preview");
                  } else {
                    setMode("live");
                    void voice.start();
                  }
                }}
              >
                {voice.connected ? "End conversation" : "Start a conversation"}
              </Button>
              <a href="#engine-gallery">
                Explore the engine <ArrowDown size={13} />
              </a>
            </div>
            <ul className="product-hero-features">
              <li>
                <AudioLines size={14} />
                <span>Responsive microphone</span>
              </li>
              <li>
                <ShieldCheck size={14} />
                <span>Local speech models</span>
              </li>
              <li>
                <LockKeyhole size={14} />
                <span>Confirmed actions</span>
              </li>
            </ul>
          </div>
          <div className="product-orb-panel">
            {mode === "preview" ? (
              <LandingOrb />
            ) : (
              <div className="product-live-orb">
                <Button
                  className="close-live-orb"
                  variant="ghost"
                  size="sm"
                  icon={<X size={12} />}
                  onClick={() => {
                    voice.end();
                    setMode("preview");
                  }}
                >
                  Close live view
                </Button>
                <VoiceOrb
                  input={voice.analyser}
                  output={voice.outputAnalyser}
                  active={voice.connected}
                  state={voice.state}
                  disabled={!health.data?.ready && !voice.connected}
                  onPress={() => {
                    if (voice.connected) voice.end();
                    else void voice.start();
                  }}
                />
                <VoiceCapture
                  connected={voice.connected}
                  muted={voice.muted}
                  state={voice.state}
                  ready={!!health.data?.ready}
                  onStart={() => void voice.start()}
                  onEnd={() => {
                    voice.end();
                    setMode("preview");
                  }}
                  onMute={voice.toggleMute}
                />
                {!health.data?.ready && (
                  <details className="product-setup-note">
                    <summary>
                      <Circle size={10} />
                      Voice setup required
                      <ChevronRight size={11} />
                    </summary>
                    <p>
                      {health.data?.model_error ||
                        health.error ||
                        "Start the local backend, configure your provider key and download the documented speech models."}
                    </p>
                    <button onClick={health.reload}>Check again</button>
                  </details>
                )}
                {voice.error && (
                  <p className="product-call-error" role="alert">
                    {voice.error}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
        {(voice.connected || voice.transcript.length > 0) && (
          <section className="product-container landing-live-session">
            <div className="landing-live-transcript">
              <header>
                <strong>Live conversation</strong>
                <Badge tone={voice.connected ? "info" : "neutral"} dot>
                  {voice.connected ? voice.state : "Ended"}
                </Badge>
              </header>
              <div aria-live="polite">
                {voice.transcript.length ? (
                  voice.transcript.slice(-6).map((entry, index) => (
                    <article key={index}>
                      <span>{entry.role === "user" ? "You" : "fennvox"}</span>
                      <p>{entry.text}</p>
                    </article>
                  ))
                ) : (
                  <p className="muted">
                    Speak a maintenance report. Final transcripts appear here.
                  </p>
                )}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (message.trim()) {
                    voice.text(message.trim());
                    setMessage("");
                  }
                }}
              >
                <input
                  ref={input}
                  aria-label="Message for the live maintenance session"
                  placeholder="Or type a maintenance report..."
                  maxLength={1000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  disabled={!voice.connected}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!voice.connected || !message.trim()}
                  type="submit"
                >
                  Send
                </Button>
              </form>
              {voice.tools.slice(-2).map((tool, index) => (
                <ToolCallCard key={tool.call_id || index} tool={tool} />
              ))}
            </div>
            {voice.draft && (
              <TicketApproval
                draft={voice.draft}
                ticket={voice.ticket}
                pending={pending}
                connected={voice.connected}
                onApprove={() => {
                  setPending(true);
                  voice.confirm();
                }}
                onEdit={() => input.current?.focus()}
              />
            )}
          </section>
        )}
        <section
          id="engine-gallery"
          className="engine-gallery product-container"
          aria-labelledby="engine-gallery-title"
        >
          <header className="gallery-intro" data-reveal>
            <div>
              <span className="product-section-number">
                THE WORKSPACE, UP CLOSE
              </span>
              <h2 id="engine-gallery-title">
                Every turn.
                <br />
                In full context.
              </h2>
            </div>
            <p>
              Follow the pipeline, inspect an interruption or look through the
              usage records. These are the same controls you use in the
              playground.
            </p>
          </header>
          <LandingShowcase>
            <LandingTeaser
              id="pipeline"
              kind="pipeline"
              passive={false}
              number="01 / PIPELINE"
              title="Pipeline"
              description="From microphone frames to grounded tools and ordered speech."
              href="/playground?view=architecture"
            >
              <ArchitectureGraph
                health={health.data}
                state={voice.state}
                connected={voice.connected}
                onInspect={setInspectedStage}
              />
            </LandingTeaser>
            <LandingTeaser
              id="state-machine"
              kind="state"
              passive={false}
              number="02 / STATE MACHINE"
              title="State machine"
              description="New speech clears the old response. Explore the paths back to listening."
              href="/playground?view=architecture&tab=states"
            >
              <StateInvestigation
                state={voice.state}
                connected={voice.connected}
              />
            </LandingTeaser>
            <LandingTeaser
              id="audio-contract"
              kind="contract"
              passive={false}
              number="03 / AUDIO CONTRACT"
              title="Audio contract"
              description="Framing, sequence numbers and playback acknowledgments, down to the byte."
              href="/playground?view=architecture&tab=protocol"
            >
              <AudioContract health={health.data} />
            </LandingTeaser>
            <LandingTeaser
              id="roadmap"
              kind="roadmap"
              passive={false}
              number="04 / DELIVERY GATES"
              title="Delivery gates"
              description="Checked code, live acceptance and future hardening stay distinct."
              href="/playground?view=architecture&tab=roadmap"
            >
              <ArchitectureRoadmap />
            </LandingTeaser>
          </LandingShowcase>
        </section>
        <section
          className="metrics-gallery product-container"
          aria-labelledby="metrics-gallery-title"
        >
          <header className="gallery-intro" data-reveal>
            <h2 id="metrics-gallery-title">
              Know what happened.
              <br />
              Know what it used.
            </h2>
            <p>
              Inspect conversation quality and provider-reported usage
              separately. Explore an illustrative workspace below. Your
              playground shows only its own recorded data.
            </p>
          </header>
          <p className="landing-sample-label">
            Sample workspace · Illustrative data, not measured performance
          </p>
          <div className="metrics-gallery-previews">
            <LandingTeaser
              id="analytics"
              kind="analytics"
              passive
              number="05 / ANALYTICS"
              title="Analytics"
              description="Conversation counts, first audio, interruptions and tool outcomes."
              href="/playground?view=analytics"
              hint="Illustrative sample data"
            >
              <AnalyticsDashboard
                data={LANDING_SAMPLE_ANALYTICS}
                onRetry={() => {}}
                onOpenPlayground={openWorkspace}
                onNavigate={(view) => router.push(`/playground?view=${view}`)}
                runtime={runtime}
              />
            </LandingTeaser>
            <LandingTeaser
              id="usage"
              kind="usage"
              passive
              number="06 / USAGE"
              title="Usage & metrics"
              description="Per-turn units and model/channel breakdowns. Partial reports stay visible."
              href="/playground?view=usage"
              hint="Reported units only · incomplete reports remain explicit"
            >
              <UsageDashboard previewData={LANDING_SAMPLE_USAGE} />
            </LandingTeaser>
          </div>
          <LandingRecords analytics={LANDING_SAMPLE_ANALYTICS} />
        </section>
        <LandingCapabilities />
        <section className="product-container product-final" data-reveal>
          <div className="final-invitation">
            <span className="product-section-number">
              <span className="final-status-dot" /> YOUR NEXT CONVERSATION
            </span>
            <h2>
              Give your voice
              <br />
              <span>somewhere to go.</span>
            </h2>
            <p>
              Speak the report. Inspect the evidence.
              <br />
              Keep the final decision.
            </p>
            <div className="final-actions">
              <Button
                variant="secondary"
                size="sm"
                iconRight={<ArrowRight size={14} />}
                onClick={openWorkspace}
              >
                Open playground
              </Button>
              <Link href="/playground?view=architecture">
                Look inside the engine <ArrowRight size={12} />
              </Link>
            </div>
          </div>
          <div className="final-signal" aria-hidden="true">
            <div className="final-signal-label">
              <AudioLines size={14} />
              <span>VOICE → CONTEXT → ACTION</span>
            </div>
            <div className="final-wave">
              {Array.from({ length: 35 }, (_, index) => (
                <i
                  key={index}
                  style={{
                    height: `${10 + Math.round(Math.sin(index * 0.66) ** 2 * (1 - Math.abs(index - 17) / 22) * 52)}px`,
                    animationDelay: `${index * -80}ms`,
                  }}
                />
              ))}
            </div>
            <div className="final-signal-endpoints">
              <span>Local speech</span>
              <LockKeyhole size={13} />
              <span>Confirmed actions</span>
            </div>
          </div>
        </section>
      </main>
      {inspectedStage !== null && (
        <StageDialog onClose={() => setInspectedStage(null)}>
          <EngineStageInspector
            index={inspectedStage}
            health={health.data}
            connected={voice.connected}
          />
        </StageDialog>
      )}
      <footer className="product-footer product-container">
        <div className="footer-identity">
          <Link href="/" className="product-brand">
            <Image src="/logo.png" alt="" width={24} height={24} />
            <span>fennvox.</span>
          </Link>
          <span>A conversation. A clear next step.</span>
        </div>
        <div
          className="footer-stack"
          aria-label="Built with Python, FastAPI, Next.js, React and SQLite"
        >
          {[
            {
              name: "Python",
              slug: "python",
              asset: "python-original",
              href: "https://www.python.org/",
            },
            {
              name: "FastAPI",
              slug: "fastapi",
              asset: "fastapi-original",
              href: "https://fastapi.tiangolo.com/",
            },
            {
              name: "Next.js",
              slug: "nextjs",
              asset: "nextjs-original",
              href: "https://nextjs.org/",
            },
            {
              name: "React",
              slug: "react",
              asset: "react-original",
              href: "https://react.dev/",
            },
            {
              name: "SQLite",
              slug: "sqlite",
              asset: "sqlite-original",
              href: "https://www.sqlite.org/",
            },
          ].map(({ name, slug, asset, href }) => (
            <a
              href={href}
              key={slug}
              aria-describedby={`stack-tooltip-${slug}`}
              aria-label={name}
              target="_blank"
              rel="noreferrer"
            >
              <Image
                src={`https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/${slug}/${asset}.svg`}
                alt=""
                width={17}
                height={17}
                unoptimized
                className={slug === "nextjs" ? "stack-icon-light" : undefined}
              />
              <span
                id={`stack-tooltip-${slug}`}
                role="tooltip"
                className="stack-tooltip"
              >
                {name}
              </span>
            </a>
          ))}
        </div>
        <div className="footer-bottom">
          <span>Local speech. Inspectable actions.</span>
          <div>
            <Link href="/playground">Playground</Link>
            <Link href="/playground?view=architecture">Architecture</Link>
            <a href="#voice">
              Back to top <ArrowRight size={12} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
