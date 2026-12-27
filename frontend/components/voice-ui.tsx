"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCheck,
  ChevronDown,
  Loader2,
  ShieldCheck,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FennMascot } from "./ui/fenn-mascot";
import type { Draft, ToolEvent } from "@/lib/use-voice";

// Original fennvox components based on publicly documented affectUI interaction patterns.
export function TextReveal({
  text,
  as: Tag = "span",
  className = "",
  delay = 0,
}: {
  text: string;
  as?: "span" | "h1" | "h2" | "p";
  className?: string;
  delay?: number;
}) {
  const element = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          target.dataset.revealed = "true";
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    target.dataset.animated = "true";
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return (
    <Tag
      ref={element as React.RefObject<HTMLHeadingElement>}
      className={`text-reveal ${className}`}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split(" ").map((word, index) => (
          <span
            className="reveal-word"
            key={index}
            style={
              { "--word-delay": `${delay + index * 65}ms` } as CSSProperties
            }
          >
            {word}{" "}
          </span>
        ))}
      </span>
    </Tag>
  );
}

const PHASES: Record<string, string> = {
  connecting: "Connecting audio",
  listening: "Listening to you",
  transcribing: "Transcribing your speech",
  thinking: "Reasoning about your request",
  speaking: "Speaking with you",
  interrupted: "You have the floor",
  error: "Ready to retry",
  idle: "Ready for a conversation",
};
/** Follows a running playground call onto every page. Without a call there is nothing to show. */
export function AgentIsland({
  state,
  connected,
  tools,
  onStop,
  onReturn,
}: {
  state: string;
  connected: boolean;
  tools: ToolEvent[];
  onReturn?: () => void;
  onStop: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const working = ["connecting", "transcribing", "thinking"].includes(state);
  useEffect(() => {
    if (!open) return;
    const click = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (!connected && state !== "connecting") return null;
  return (
    <div className={`agent-island ${open ? "is-expanded" : ""}`} ref={root}>
      <button
        ref={trigger}
        className="island-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <span
          className={`island-indicator ${working ? "working" : connected ? "connected" : ""}`}
        >
          {working ? <Loader2 size={16} /> : <Activity size={16} />}
        </span>
        <span className="island-label" key={state}>
          {PHASES[state] || state}
        </span>
        <ChevronDown size={14} />
      </button>
      <div id={id} className="island-drawer" hidden={!open}>
        <div className="island-drawer-heading">
          <span>Call in progress</span>
          <span className={`dot ${connected ? "green" : ""}`} />
        </div>
        <ol>
          {tools
            .filter((tool) => tool.status !== "running")
            .slice(-3)
            .map((tool, index) => (
              <li key={index}>
                <Check size={13} />
                <code>{tool.name}</code>
                <span>{tool.status}</span>
              </li>
            ))}
        </ol>
        {!tools.length && (
          <p>Machine lookups and tickets from this call show here.</p>
        )}
        {onReturn && <Button variant="outline" className="w-full" onClick={() => { setOpen(false); onReturn(); }}>Back to the call</Button>}
        {connected && (
          <Button variant="destructive" className="w-full" onClick={onStop}>
            <Square size={13} /> End this call
          </Button>
        )}
      </div>
    </div>
  );
}

export function ThinkingLoader({ state }: { state: string }) {
  return (
    <div className="thinking-loader" role="status">
      <FennMascot size={28} expression="working"/>
      <span className="thinking-rays" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <i key={index} style={{ "--ray": index } as CSSProperties} />
        ))}
      </span>
      <span key={state} className="thinking-label">
        {PHASES[state] || state}
      </span>
    </div>
  );
}

export function ToolCallCard({ tool }: { tool: ToolEvent }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const result = tool.result;
  const blocked = result?.error_code === "policy_blocked" || (typeof result?.error === "string" && result.error.includes("disabled by local policy"));
  const label = ({lookup_equipment:"Look up equipment", list_existing_tickets:"Check existing tickets", draft_ticket:"Prepare ticket draft", create_ticket:"Create ticket"} as Record<string,string>)[tool.name] ?? tool.name;
  const statusText = blocked ? "Blocked by workspace policy" : tool.status === "not_found" ? "Equipment not found" : tool.status === "ambiguous" ? "Multiple equipment matches" : tool.status === "running" ? "Working…" : tool.status === "success" ? "Evidence recorded" : typeof result?.error === "string" ? result.error : "Operation failed";
  return (
    <div className={`activity-call ${blocked || tool.status === "not_found" || tool.status === "ambiguous" ? "error" : tool.status}`}>
      <button
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="activity-call-trigger"
      >
        <span className="activity-glyph">
          {tool.status === "running" ? (
            <Loader2 className="animate-spin" size={15} />
          ) : (blocked || ["error","not_found","ambiguous"].includes(tool.status)) ? (
            <X size={15} />
          ) : (
            <Check size={15} />
          )}
        </span>
        <span>
          <strong>{label}</strong>
          <small>{statusText}</small>
        </span>
        <ChevronDown size={14} />
      </button>
      <div id={id} hidden={!open} className="activity-call-details">
        <label>ARGUMENTS</label>
        <pre>{JSON.stringify(tool.arguments || {}, null, 2)}</pre>
        {tool.result && (
          <>
            <label>RESULT</label>
            <pre>{JSON.stringify(tool.result, null, 2)}</pre>
          </>
        )}
      </div>
    </div>
  );
}

export function TicketApproval({
  draft,
  ticket,
  pending,
  connected,
  onApprove,
  onEdit,
}: {
  draft: Draft;
  ticket: string | null;
  pending: boolean;
  connected: boolean;
  onApprove: () => void;
  onEdit: () => void;
}) {
  const title = useId();
  return (
    <section
      className={`approval-review ${ticket ? "approved" : ""}`}
      aria-labelledby={title}
      aria-busy={pending}
    >
      <div className="approval-intro">
        <span className="approval-mascot"><FennMascot size={51} expression={ticket?"success":pending?"working":"locked"}/></span>
        <div>
          <span className="approval-eyebrow">
            {ticket ? "ACTION COMPLETED" : "YOUR APPROVAL IS REQUIRED"}
          </span>
          <h3 id={title}>
            {ticket ? "Ticket created" : "Review before we act."}
          </h3>
        </div>
      </div>
      <div className="approval-facts">
        <div>
          <span>Equipment</span>
          <strong>{draft.asset_id}</strong>
        </div>
        <div>
          <span>Reported urgency</span>
          <strong className="urgency-label">{draft.reported_urgency}</strong>
        </div>
      </div>
      <div className="approval-issue">
        <span>REPORTED ISSUE</span>
        <p>{draft.issue}</p>
      </div>
      <div className="approval-assurance">
        <ShieldCheck size={16} />
        <p>
          {ticket
            ? `Saved successfully as ${ticket}.`
            : "Creating this ticket changes your warehouse records. Check the details, then confirm."}
        </p>
      </div>
      <Button
        className="w-full approval-submit"
        disabled={!connected || !!ticket || pending}
        onClick={onApprove}
      >
        {ticket ? (
          <CheckCheck size={17} />
        ) : pending ? (
          <Loader2 size={17} className="animate-spin" />
        ) : (
          <Check size={17} />
        )}{" "}
        {ticket
          ? "Confirmed and created"
          : pending
            ? "Creating your ticket…"
            : "Confirm ticket"}
      </Button>
      {!ticket && (
        <Button
          variant="ghost"
          className="w-full mt-2"
          disabled={!connected || pending}
          onClick={onEdit}
        >
          Edit the details <ArrowRight size={15} />
        </Button>
      )}
    </section>
  );
}

export function FeatureCard({
  icon,
  title,
  children,
  index,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  index: string;
}) {
  return (
    <article className="landing-feature">
      <div className="feature-top">
        <span>{index}</span>
        <Wrench size={14} />
      </div>
      <div className="feature-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{children}</p>
    </article>
  );
}
