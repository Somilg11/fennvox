"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { DEVELOPER_MODE } from "@/lib/developer-mode";
import { Button } from "./ui/affect-button";

export type GuideView = "machines" | "settings" | "playground" | "tickets" | "history" | "permissions";
type Step = { view: GuideView; target: string; title: string; text: string; example?: string; link?: { href: string; label: string } };
const ALL_STEPS: Step[] = [
  { view: "machines", target: ".agent-assets-intro", title: "List your machines", text: "Add machines one by one, or import the Excel or CSV list you already have. Workers can only report machines on this list." },
  { view: "machines", target: ".machine-grid > :first-child", title: "Teach the helper each machine", text: "Open a machine and add its model and a few notes, or its manual as a PDF or photo. Sarvam drafts the details and you check them. Then simple questions get an answer on the call, without a ticket." },
  { view: "settings", target: "[data-guide='links']", title: "Share two links", text: "Send the call link to workers so they can report a problem. The ticket board link shows everyone what is being fixed. Neither needs a login." },
  { view: "playground", target: ".voice-card", title: "Make a test call", text: "Pick a language and start the call. Headphones work best. No microphone? Start a text session instead.", link: { href: "/playground/orb-preview", label: "See all orb states" } },
  { view: "playground", target: ".transcript-card", title: "Say what is wrong", text: "Name the machine, the problem and how urgent it is. You can interrupt to correct the helper. For example:", example: "Conveyor 04 is making a grinding noise. This is high urgency." },
  { view: "playground", target: ".ticket-card", title: "Check it, then confirm", text: "The helper shows a draft here first. Say “confirm ticket” or press the button. Nothing is raised before that." },
  { view: "tickets", target: ".desk-columns > .desk-panel", title: "Fix it, then mark it done", text: "Every confirmed ticket lands here, most urgent first, with the name and number of whoever raised it. Only you can mark it done." },
  { view: "history", target: ".history-master-detail", title: "Look back at any call", text: "Open a call to read what was said and what the helper checked. Audio is never saved." },
  { view: "permissions", target: ".policy-modes", title: "Decide what the helper may do", text: "Choose which actions it may take during a call. You can change this at any time." },
];
const STEPS = ALL_STEPS.filter((step) => DEVELOPER_MODE || step.view !== "playground");
export const PLAYGROUND_STEP = Math.max(0, STEPS.findIndex((step) => step.view === "playground"));

const GAP = 14;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/** Walks through the app one part at a time. The part in focus stays clear, the rest is dimmed. */
export function GuideTour({ start = 0, onView, onClose }: { start?: number; onView: (view: GuideView) => void; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const hole = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const latest = useRef({ onView, onClose });
  useEffect(() => {
    latest.current = { onView, onClose };
  });
  useEffect(() => latest.current.onView(step.view), [step]);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => latest.current.onClose(), 200);
    return () => clearTimeout(timer);
  }, [closing]);
  // Follow the target every frame: its page may still be loading, scrolling or resizing.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let frame = 0;
    let previous = "";
    let scrolled = false;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const spot = hole.current;
      const panel = card.current;
      if (!spot || !panel) return;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const phone = width <= 640;
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      const target = document.querySelector<HTMLElement>(step.target);
      if (!target && performance.now() - began < 1500) return;
      if (target && !scrolled) {
        scrolled = true;
        const tall = phone || target.offsetHeight > height * 0.7;
        target.scrollIntoView({ block: tall ? "start" : "center", behavior: still ? "auto" : "smooth" });
      }
      const box = target?.getBoundingClientRect();
      const floor = phone ? height - h - GAP * 2 : height - 8;
      const left = box ? clamp(box.left - 6, 8, width - 8) : width / 2;
      const right = box ? clamp(box.right + 6, left, width - 8) : left;
      const top = box ? clamp(box.top - 6, 8, floor) : height / 2;
      const bottom = box ? clamp(box.bottom + 6, top, floor) : top;
      let x = clamp(left, GAP, width - w - GAP);
      let y = height - h - GAP;
      if (!box) [x, y] = [(width - w) / 2, (height - h) / 2];
      else if (!phone) {
        const beside = clamp(top, GAP, height - h - GAP);
        if (right + GAP + w + GAP <= width) [x, y] = [right + GAP, beside];
        else if (bottom + GAP + h + GAP <= height) y = bottom + GAP;
        else if (left - GAP - w >= GAP) [x, y] = [left - GAP - w, beside];
        else if (top - GAP - h >= GAP) y = top - GAP - h;
        else [x, y] = [right - w - GAP, bottom - h - GAP];
      }
      const next = [left, top, right - left, bottom - top, x, y].map(Math.round).join();
      if (next === previous) return;
      previous = next;
      Object.assign(spot.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      panel.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      // The first placement appears in position; later ones glide there.
      if (!dialog.current?.dataset.placed) requestAnimationFrame(() => dialog.current?.setAttribute("data-placed", "true"));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [step]);
  const back = () => setIndex((value) => Math.max(0, value - 1));
  const next = () => (last ? setClosing(true) : setIndex((value) => Math.min(STEPS.length - 1, value + 1)));
  return (
    <dialog
      ref={dialog}
      className="tour"
      data-closing={closing || undefined}
      aria-labelledby="tour-title"
      onCancel={(event) => { event.preventDefault(); setClosing(true); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" && !last) next();
        if (event.key === "ArrowLeft") back();
      }}
    >
      <div ref={hole} className="tour-hole" />
      <div ref={card} className="tour-card">
        <header>
          <span>Step {index + 1} of {STEPS.length}</span>
          <button type="button" aria-label="Close guide" onClick={() => setClosing(true)}><X size={16} /></button>
        </header>
        <div className="tour-text" key={index} aria-live="polite">
          <h2 id="tour-title">{step.title}</h2>
          <p>{step.text}</p>
          {step.example && <blockquote>{step.example}</blockquote>}
          {step.link && <Link href={step.link.href}>{step.link.label} <ArrowUpRight size={13} /></Link>}
        </div>
        <div className="tour-progress" aria-hidden="true">{STEPS.map((item, position) => <i key={item.title} data-done={position <= index || undefined} />)}</div>
        <div className="tour-actions">
          <Button size="sm" variant="ghost" icon={<ArrowLeft size={14} />} disabled={index === 0} onClick={back}>Back</Button>
          <Button size="sm" autoFocus iconRight={last ? undefined : <ArrowRight size={14} />} onClick={next}>{last ? "Finish" : "Next"}</Button>
        </div>
      </div>
    </dialog>
  );
}
