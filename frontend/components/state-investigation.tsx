"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  ChevronRight,
  GitBranch,
  Info,
  LockKeyhole,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/affect-button";
import { Select } from "@/components/ui/select";
import { ENGINE_STATES, ENGINE_TRANSITIONS } from "@/lib/state-machine.mjs";
import { duration, exportJson, useRemote } from "./operations-data";
import type { Analytics } from "./analytics-dashboard";
const positions: Record<string, { x: number; y: number; w: number }> = {
  idle: { x: 22, y: 72, w: 105 },
  listening: { x: 175, y: 72, w: 145 },
  transcribing: { x: 250, y: 154, w: 170 },
  thinking: { x: 455, y: 225, w: 170 },
  speaking: { x: 680, y: 296, w: 165 },
  interrupted: { x: 440, y: 367, w: 170 },
  error: { x: 730, y: 438, w: 145 },
  resume: { x: 820, y: 72, w: 155 },
};
export function StateInvestigation({
  state,
  connected,
}: {
  state: string;
  connected: boolean;
}) {
  const [selected, setSelected] = useState("thinking");
  const [transition, setTransition] = useState("transcript");
  const [group, setGroup] = useState("all");
  const [motionPaused, setMotionPaused] = useState(false);
  const motionPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = motionPanel.current;
    if (!panel) return;
    const update = () => {
      panel.dataset.pageVisible = String(!document.hidden);
    };
    const observer = new IntersectionObserver(([entry]) => {
      panel.dataset.inView = String(entry.isIntersecting);
    });
    observer.observe(panel);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const stepList = useRef<HTMLDivElement>(null);
  const { data, error } = useRemote<Analytics>("analytics");
  const current = connected ? state : "idle";
  const inspected =
    ENGINE_STATES.find((item) => item.id === selected) || ENGINE_STATES[0];
  const visible = ENGINE_TRANSITIONS.filter(
    (item) => group === "all" || item.group === group,
  );
  const activeStep = ENGINE_TRANSITIONS.find((item) => item.id === transition)!;
  const intervals = ENGINE_STATES.filter((item) => item.id !== "idle");
  const total = intervals.reduce(
    (sum, item) => sum + (data?.state_time?.[item.id] || 0),
    0,
  );
  function inspectTransition(id: string) {
    const item = ENGINE_TRANSITIONS.find((row) => row.id === id)!;
    setTransition(id);
    setSelected(item.to);
  }
  function inspectState(id: string, resetGroup = false) {
    const candidates = resetGroup ? ENGINE_TRANSITIONS : visible;
    const item =
      candidates.find((row) => row.to === id) ||
      candidates.find((row) => row.from === id) ||
      ENGINE_TRANSITIONS.find((row) => row.to === id || row.from === id);
    setSelected(id);
    if (item) {
      setTransition(item.id);
      if (resetGroup || !visible.some((row) => row.id === item.id))
        setGroup("all");
    }
  }
  function handleStepKey(event: KeyboardEvent, index: number) {
    let next = index;
    if (event.key === "ArrowDown")
      next = Math.min(visible.length - 1, index + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = visible.length - 1;
    else return;
    event.preventDefault();
    inspectTransition(visible[next].id);
    const element = stepList.current?.querySelector<HTMLButtonElement>(
      `[data-step="${next}"]`,
    );
    element?.focus({ preventScroll: true });
    if (element && stepList.current) {
      const top = element.offsetTop;
      if (top < stepList.current.scrollTop) stepList.current.scrollTop = top;
      else if (
        top + element.offsetHeight >
        stepList.current.scrollTop + stepList.current.clientHeight
      )
        stepList.current.scrollTop =
          top + element.offsetHeight - stepList.current.clientHeight;
    }
  }
  function path(from: string, to: string) {
    const a = positions[from],
      b = positions[to];
    if (from === "idle" && to === "listening")
      return `M${a.x + a.w},${a.y + 15}H${b.x}`;
    if (to === "listening") {
      const end = positions.resume;
      return `M${a.x + a.w},${a.y + 15}H${end.x + end.w / 2}Q${end.x + end.w / 2 + 7},${a.y + 15} ${end.x + end.w / 2 + 7},${a.y + 8}V${end.y + 30}`;
    }
    const start = a.x + a.w * 0.75;
    const target = b.x;
    const y = b.y + 15;
    const turn = a.y + 30 + 18;
    return `M${start},${a.y + 30}V${turn}Q${start},${turn + 7} ${start + 7},${turn + 7}H${target - 12}Q${target - 5},${turn + 7} ${target - 5},${turn + 14}V${y - 7}Q${target - 5},${y} ${target + 2},${y}H${target + 5}`;
  }
  const keyNodes = [
    ...ENGINE_STATES,
    { ...ENGINE_STATES[1], id: "resume", label: "Resume listening" },
  ];
  return (
    <div className="state-investigation">
      <div className="investigation-toolbar">
        <div>
          <Badge tone={connected ? "info" : "neutral"} dot>
            {connected ? `Current: ${state}` : "Disconnected · idle"}
          </Badge>
          <span>7 states · {ENGINE_TRANSITIONS.length} transition rules</span>
        </div>
        <div>
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw size={12} />}
            onClick={() => {
              inspectState(current, true);
            }}
          >
            Follow current
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<ArrowDownToLine size={12} />}
            onClick={() =>
              exportJson(
                { states: ENGINE_STATES, transitions: ENGINE_TRANSITIONS },
                "fennvox-state-contract.json",
              )
            }
          >
            Export
          </Button>
        </div>
      </div>
      <section className="investigation-flow operation-surface">
        <header>
          <div>
            <GitBranch size={15} />
            <strong>Conversation state flow</strong>
            <span className="flow-motion-label">
              Visual flow · left to right
            </span>
          </div>
          <div className="investigation-flow-controls">
            <Button
              className="flow-motion-toggle"
              variant="ghost"
              size="sm"
              icon={motionPaused ? <Play size={12} /> : <Pause size={12} />}
              aria-pressed={motionPaused}
              aria-label={
                motionPaused
                  ? "Resume visual flow animation"
                  : "Pause visual flow animation"
              }
              onClick={() => setMotionPaused((value) => !value)}
            >
              {motionPaused ? "Play" : "Pause"}
            </Button>
            <Select
              aria-label="Transition branch"
              value={group}
              onValueChange={(value) => {
                setGroup(value);
                const first = ENGINE_TRANSITIONS.find(
                  (row) => value === "all" || row.group === value,
                );
                if (first) inspectTransition(first.id);
              }}
              options={[
                { value: "all", label: "All branches" },
                { value: "normal", label: "Normal turn" },
                { value: "interruption", label: "Barge-in" },
                { value: "failure", label: "Failure recovery" },
              ]}
            />
          </div>
        </header>
        <div className="investigation-flow-scroll">
          <div
            ref={motionPanel}
            className={`investigation-branches ${motionPaused ? "is-motion-paused" : ""}`}
          >
            <span className="state-flow-scanner" aria-hidden="true" />
            <div className="investigation-axis">
              {[
                "Admission",
                "Speech input",
                "Reasoning",
                "Speech output",
                "Recovery",
              ].map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            <svg
              viewBox="0 0 1000 500"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {ENGINE_TRANSITIONS.map((item) => {
                const color = ENGINE_STATES.find(
                  (row) => row.id === item.to,
                )!.color;
                return (
                  <path
                    key={item.id}
                    d={path(item.from, item.to)}
                    style={{ "--branch-color": color } as CSSProperties}
                    className={`flow-connection ${group !== "all" && group !== item.group ? "is-muted" : ""} ${transition === item.id ? "is-selected" : ""} ${item.group === "normal" ? "normal-branch" : ""}`}
                  />
                );
              })}
              <path className="session-spine" d="M127 87H975" />
            </svg>
            {keyNodes.map((item) => {
              const at = positions[item.id];
              const id = item.id === "resume" ? "listening" : item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected === id}
                  onClick={() => inspectState(id)}
                  className={`investigation-state ${selected === id ? "is-selected" : ""} ${current === id ? "is-current" : ""}`}
                  style={
                    {
                      left: `${at.x / 10}%`,
                      top: at.y,
                      width: `${at.w / 10}%`,
                      "--state-color": item.color,
                    } as CSSProperties
                  }
                >
                  <i />
                  <span>{item.label}</span>
                  {current === id && <b>current</b>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="investigation-context">
          <div className="investigation-context-caption">
            <span>Observed state time</span>
            <span>
              {total
                ? `${duration(total)} · completed intervals`
                : error
                  ? "Observations unavailable"
                  : "No completed intervals"}
            </span>
          </div>
          <div className="investigation-context-grid">
            {intervals.map((item) => {
              const value = data?.state_time?.[item.id] || 0;
              return (
                <button
                  key={item.id}
                  onClick={() => inspectState(item.id)}
                  aria-label={`Inspect ${item.label}. ${value ? duration(value) : "No observations"}`}
                >
                  <i style={{ background: item.color }} />
                  <span>{item.label}</span>
                  <div>
                    <span
                      style={{
                        width: `${total ? (value / total) * 100 : 0}%`,
                        background: item.color,
                      }}
                    />
                  </div>
                  <strong>{value ? duration(value) : "—"}</strong>
                </button>
              );
            })}
          </div>
          <p className="investigation-observation-scope">
            {data?.window ||
              "State behavior is inspectable while observations load."}{" "}
            Active intervals appear after a state boundary.
          </p>
        </div>
      </section>
      <div className="investigation-detail-grid">
        <section>
          <div className="section-caption">
            <span>
              Transition steps <span>{visible.length}</span>
            </span>
            <span>Engine contract</span>
          </div>
          <div
            ref={stepList}
            className="investigation-steps operation-surface"
            role="group"
            aria-label="State transition steps"
          >
            {visible.map((item, index) => {
              const color = ENGINE_STATES.find(
                (row) => row.id === item.to,
              )!.color;
              return (
                <button
                  key={item.id}
                  data-step={index}
                  tabIndex={item.id === transition ? 0 : -1}
                  aria-pressed={item.id === transition}
                  onKeyDown={(event) => handleStepKey(event, index)}
                  onClick={() => inspectTransition(item.id)}
                  className={transition === item.id ? "is-selected" : ""}
                >
                  <span
                    className="step-pixel"
                    style={{ "--pixel-color": color } as CSSProperties}
                  >
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <div>
                    <strong>{item.label}</strong>
                    <small>
                      {item.from} <ArrowRight size={10} />
                      {item.to}
                    </small>
                  </div>
                  <span className={`transition-kind ${item.group}`}>
                    {item.group === "normal"
                      ? "Normal"
                      : item.group === "failure"
                        ? "Recovery"
                        : "Barge-in"}
                  </span>
                  <ChevronRight size={12} />
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <div className="section-caption">
            <span>State inspector</span>
            <span>Read only</span>
          </div>
          <div className="investigation-inspector operation-surface">
            <div className="investigation-inspector-title">
              <span
                className="inspector-state-mark"
                style={{
                  background: `${inspected.color}20`,
                  color: inspected.color,
                }}
              >
                <GitBranch size={19} />
              </span>
              <div>
                <h2>{inspected.label}</h2>
                <p>{inspected.owner}</p>
              </div>
              {current === inspected.id && (
                <Badge tone="info" dot>
                  Current
                </Badge>
              )}
            </div>
            <p className="investigation-state-description">
              {inspected.detail}
            </p>
            <div className="investigation-io">
              <div>
                <span>Input</span>
                <p>{inspected.input}</p>
              </div>
              <div>
                <span>Output</span>
                <p>{inspected.output}</p>
              </div>
            </div>
            <h3>Selected transition</h3>
            <div className="inspected-transition">
              <span>{activeStep.from}</span>
              <ArrowRight size={12} />
              <span>{activeStep.to}</span>
            </div>
            <p className="inspected-trigger">{activeStep.trigger}</p>
            <div className="investigation-invariant">
              <ShieldCheck size={15} />
              <p>{inspected.invariant}</p>
            </div>
            <div className="investigation-runtime-facts">
              <div>
                <span>Live state</span>
                <strong>{current}</strong>
              </div>
              <div>
                <span>Input</span>
                <strong>Concurrent task</strong>
              </div>
              <div>
                <span>Output gate</span>
                <strong>Response ID</strong>
              </div>
            </div>
          </div>
        </section>
      </div>
      <section className="investigation-result operation-surface">
        <div>
          <LockKeyhole size={16} />
          <strong>Recovery contract</strong>
          <span>Server enforced</span>
        </div>
        <div>
          <p>
            <Check size={13} />
            Barge-in cancels the old response and clears playback before
            persistence.
          </p>
          <p>
            <Check size={13} />
            Failures record their outcome. They never imply a ticket was
            created.
          </p>
          <p>
            <Info size={13} />
            This is a structural state map, not a replay or measured timeline.
            Text turns can enter thinking directly. Ending closes the session.
          </p>
        </div>
      </section>
    </div>
  );
}
