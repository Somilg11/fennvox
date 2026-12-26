"use client";

import Image from "next/image";
import { EditorialBackdrop } from "./editorial-art";
import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AudioLines,
  Cable,
  GitBranch,
  Layers3,
  ShieldCheck,
  Workflow,
  Check,
  Mic,
  Server,
} from "lucide-react";

const views = [
  { name: "Pipeline", detail: "Follow the handoffs", icon: Workflow },
  { name: "State machine", detail: "Trace an interruption", icon: GitBranch },
  { name: "Audio contract", detail: "Inspect the wire format", icon: Cable },
  { name: "Delivery gates", detail: "See what is verified", icon: Layers3 },
];

/** A bounded interactive workspace, with accessible keyboard selection. */
export function LandingShowcase({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const windowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const panel = windowRef.current?.querySelector<HTMLElement>(
        `#engine-panel-${selected}`,
      );
      for (const viewport of panel?.querySelectorAll<HTMLElement>(
        ".teaser-preview, .hq-graph-scroll, .investigation-flow-scroll, .roadmap-scroll",
      ) ?? []) {
        viewport.scrollTo({
          left: (viewport.scrollWidth - viewport.clientWidth) / 2,
          top: 0,
          behavior: "auto",
        });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selected]);
  return (
    <div className="engine-showcase" data-reveal>
      <div
        className="engine-selector"
        role="tablist"
        aria-label="Engine previews"
        aria-orientation="vertical"
      >
        {views.map(({ name, icon: Icon }, index) => (
          <button
            key={name}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`engine-tab-${index}`}
            aria-controls={`engine-panel-${index}`}
            aria-selected={selected === index}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => {
              let next = index;
              if (event.key === "ArrowDown" || event.key === "ArrowRight")
                next = (index + 1) % views.length;
              else if (event.key === "ArrowUp" || event.key === "ArrowLeft")
                next = (index + views.length - 1) % views.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = views.length - 1;
              else return;
              event.preventDefault();
              setSelected(next);
              tabs.current[next]?.focus();
            }}
          >
            <Icon size={18} />
            <span>{name}</span>
            <span className="engine-selector-index">0{index + 1}</span>
          </button>
        ))}
      </div>
      <div ref={windowRef} className="engine-window">
        {Children.toArray(children).map((child, index) => (
          <div
            key={index}
            id={`engine-panel-${index}`}
            role="tabpanel"
            aria-labelledby={`engine-tab-${index}`}
            hidden={selected !== index}
          >
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

const capabilities = [
  {
    title: "Speech stays local.",
    label: "01 / LOCAL INFERENCE",
    icon: AudioLines,
    text: "Voice detection, transcription and synthesis run on local workers. Your selected language model receives the transcript.",
    facts: ["Silero VAD", "Faster Whisper", "Piper TTS"],
    className: "speech",
  },
  {
    title: "Interrupt at any point.",
    label: "02 / CONVERSATION CONTROL",
    icon: GitBranch,
    text: "Start speaking while a response plays. The engine cancels the old response and clears queued audio before returning to listening.",
    facts: [
      "Response epochs",
      "Queue cancellation",
      "Playback acknowledgments",
    ],
    className: "interrupt",
  },
  {
    title: "You confirm the action.",
    label: "03 / TYPED TOOLS",
    icon: ShieldCheck,
    text: "Look up the equipment, inspect the evidence and review the draft. Creating a ticket requires confirmation of the active draft.",
    facts: [
      "Validated arguments",
      "Draft review",
      "Server-enforced confirmation",
    ],
    className: "confirm",
  },
];

/** Present each implemented capability with all information visible. */
export function LandingCapabilities({ speechBackend }: { speechBackend?: string }) {
  const options = speechBackend === "sarvam" ? [{ ...capabilities[0], title: "Speak in your language.", label: "01 / SARVAM SPEECH", text: "Sarvam transcribes and synthesizes multilingual speech in the cloud. The engine keeps the conversation state and local tool workflow grounded.", facts: ["Saaras STT", "Bulbul TTS", "English, Hindi & Hinglish"] }, ...capabilities.slice(1)] : speechBackend ? capabilities : [{ ...capabilities[0], title: "Speech with context.", label: "01 / SPEECH PIPELINE", text: "Speech recognition and synthesis connect to the selected engine. The workspace lists the active provider and its data handling.", facts: ["Speech recognition", "Speech synthesis", "Conversation control"] }, ...capabilities.slice(1)];
  return (
    <section className="product-container capability-section landing-comic-section" aria-labelledby="capabilities-title" data-reveal>
      <header className="gallery-intro">
        <h2 id="capabilities-title">A voice engine<br/>you can trust.</h2>
        <p>Responsive conversations, a grounded context, and a clear boundary between suggested and confirmed actions.</p>
      </header>
      <div className="landing-capabilities-grid editorial-stage editorial-stage-features"><EditorialBackdrop scene="features"/>
        {options.map(({title, label, icon: Icon, text, facts, className}) => (
          <article key={label} className={`landing-capability-card capability-${className}`}>
            <div className="comic-panel-visual" aria-hidden="true">
              {className === "speech" ? (
                <div className="comic-preview speech-preview">
                  <div className="comic-preview-top"><Mic size={15}/> Voice conversation <span>Example</span></div>
                  <div className="comic-wave" aria-hidden="true">{[12,18,11,22,36,27,14,31,43,25,15,38,24,16,28,40,18,11,29,18,31,16,9].map((height,i)=><i key={i} style={{height}}/>)}</div>
                  <div className="comic-speech-bubble">Conveyor CV-04 में grinding noise आ रही है।</div>
                  <span className="comic-subline"><Check size={13}/> Final transcript · Hindi / English</span>
                </div>
              ) : className === "interrupt" ? (
                <div className="comic-preview interrupt-preview">
                  <div className="comic-preview-top"><GitBranch size={15}/> Session events <span>Example</span></div>
                  <ol><li><i/>Assistant speaking <small>Response 01</small></li><li><i/>New speech detected <small>Interrupt</small></li><li><i/>Queued audio cleared <small>Cancelled</small></li><li><i/>Listening resumed <small>Ready</small></li></ol>
                </div>
              ) : (
                <div className="comic-preview confirm-preview">
                  <div className="comic-preview-top"><ShieldCheck size={15}/> Maintenance ticket <span>Example</span></div>
                  <strong>Conveyor CV-04</strong><p>Grinding noise · Packing line B</p>
                  <div className="comic-confirm-status"><span>Draft only</span><span>Awaiting confirmation</span></div>
                  <div className="comic-confirm-action"><Check size={14}/> Review and confirm</div>
                </div>
              )}
            </div>
            <div className="comic-panel-copy">
              <span className="landing-role-index"><Icon size={14}/> {label}</span>
              <h3>{title}</h3><p>{text}</p>
              <ul>{facts.map(fact => <li key={fact}>{fact}</li>)}</ul>
            </div>
          </article>
        ))}
        <article className="landing-capability-card capability-runtime">
          <div className="comic-panel-visual runtime-visual">
            <Image src="/illustrations/local-engine-ink.webp" width={1536} height={864} alt="" unoptimized/>
          </div>
          <div className="comic-panel-copy">
            <span className="landing-role-index"><Server size={14}/> 04 / LOCAL ENGINE</span>
            <h3>Run in your own workspace.</h3>
            <p>The local engine stores conversations and tool evidence in SQLite. Sarvam speech runs in the cloud when configured; the local speech pipeline remains available.</p>
            <ul><li>Local records</li><li>FastAPI</li><li>Reviewed context</li></ul>
          </div>
        </article>
      </div>

    </section>
  );
}
