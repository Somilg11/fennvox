"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AudioLines,
  Cable,
  GitBranch,
  Layers3,
  Plus,
  ShieldCheck,
  Workflow,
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

/** Expandable feature panels describe implemented behavior, without invented endorsements. */
export function LandingCapabilities() {
  const [selected, setSelected] = useState(0);
  return (
    <section
      className="product-container capability-section"
      aria-label="Conversation capabilities"
      data-reveal
    >
      <div className="capability-strip">
        {capabilities.map(
          ({ title, label, icon: Icon, text, facts, className }, index) => (
            <article
              key={label}
              className={`capability-panel capability-${className}`}
              data-open={selected === index}
            >
              <h2>
                <button
                  type="button"
                  aria-label={title}
                  aria-expanded={selected === index}
                  aria-controls={`capability-content-${index}`}
                  onClick={() => setSelected(index)}
                >
                  <span>{label}</span>
                  <Plus size={20} />
                  <strong>{title}</strong>
                </button>
              </h2>
              <div
                className="capability-content"
                id={`capability-content-${index}`}
                hidden={selected !== index}
              >
                <p>{text}</p>
                <ul>
                  {facts.map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
              </div>
              <Icon className="capability-mark" size={62} aria-hidden="true" />
            </article>
          ),
        )}
      </div>
    </section>
  );
}
