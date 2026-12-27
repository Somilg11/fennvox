"use client";
import { useEffect, useState } from "react";
import { BookOpen, Check, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/use-voice";
import type { Machine, MachineDetails, MachineGuide } from "@/lib/machine-file.mjs";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { FennMascot } from "./ui/fenn-mascot";
import { SideSheet } from "./ui/side-sheet";

const blank: MachineDetails = { model: "", about: "", other_names: [], problems: [], questions: [], guides: [] };
const lines = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);
/** One entry per line, so a list can be pasted in one go. */
const LISTS = [
  { key: "other_names", label: "What workers call it", hint: "One per line, in any language.", placeholder: "badi belt\nबड़ी बेल्ट", rows: 3, most: 8 },
  { key: "problems", label: "Usual problems", hint: "One per line.", placeholder: "Belt slips when overloaded", rows: 3, most: 8 },
  { key: "questions", label: "Ask when it breaks", hint: "One per line. The helper asks the first two before it writes a ticket.", placeholder: "Is the belt still moving?", rows: 2, most: 4 },
] as const;

/** Everything about one machine. Groq drafts from the admin's words; only Save stores anything. */
export function MachineSheet({ machine, taken, onSave, ...slide }: {
  machine: Machine | null; taken: (id: string) => boolean; closing: boolean; onClose: () => void; onClosed: () => void; onSave: (machine: Machine) => Promise<string | null>;
}) {
  const [identity, setIdentity] = useState({ asset_id: machine?.asset_id ?? "", name: machine?.name ?? "", location: machine?.location ?? "" });
  const [details, setDetails] = useState<MachineDetails>({ ...blank, ...machine?.details });
  const [notes, setNotes] = useState("");
  const [unclear, setUnclear] = useState<string[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<"draft" | "save" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    api<{ ready: boolean }>("machines/draft").then((value) => active && setReady(value.ready)).catch(() => active && setReady(false));
    return () => {
      active = false;
    };
  }, []);
  const set = <K extends keyof MachineDetails>(key: K, value: MachineDetails[K]) => setDetails((current) => ({ ...current, [key]: value }));
  const setGuide = (index: number, change: Partial<MachineGuide>) =>
    set("guides", details.guides.map((guide, position) => (position === index ? { ...guide, ...change } : guide)));
  const tidy = (): MachineDetails => ({
    ...details,
    model: details.model.trim(),
    about: details.about.trim(),
    other_names: lines(details.other_names),
    problems: lines(details.problems),
    questions: lines(details.questions),
    guides: details.guides.filter((guide) => guide.task.trim() && guide.steps.trim()),
  });
  async function draft() {
    setBusy("draft");
    setError(null);
    setNotice(null);
    try {
      const result = await api<{ details: MachineDetails; unclear: string[] }>("machines/draft", {
        method: "POST",
        body: { name: identity.name, location: identity.location, notes, details: tidy() },
        timeout: 40000,
      });
      setDetails(result.details);
      setUnclear(result.unclear);
      setNotice("Draft ready below. Correct it, tick the steps you have checked, then save.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Groq could not write this.");
    } finally {
      setBusy(null);
    }
  }
  async function save() {
    if (!machine && taken(identity.asset_id)) return setError(`${identity.asset_id} is already on the list.`);
    setBusy("save");
    setError(null);
    const problem = await onSave({ ...identity, details: tidy() });
    if (problem) {
      setError(problem);
      setBusy(null);
    }
  }
  const unchecked = details.guides.filter((guide) => !guide.checked).length;
  const nameReady = identity.name.trim().length > 1;
  return (
    <SideSheet
      title={machine ? machine.name : "Add a machine"}
      subtitle={machine ? `${machine.asset_id} · What the helper knows about it.` : "The more the helper knows, the more it can answer."}
      busy={!!busy}
      {...slide}
    >
      <form className="machine-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <div className="asset-sheet-body agent-profile-form">
          {error && <div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={32} expression="alert" />{error}</div>}
          <div className="agent-form-row">
            <label>Machine number<input value={identity.asset_id} disabled={!!machine} required minLength={2} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9 .\/_\-]*" title="Letters, numbers, spaces and - / . _" placeholder="CV-05" onChange={(event) => setIdentity({ ...identity, asset_id: event.target.value.toUpperCase() })} /></label>
            <label>Make and model<input value={details.model} maxLength={80} placeholder="Acme B200" onChange={(event) => set("model", event.target.value)} /></label>
          </div>
          <div className="agent-form-row">
            <label>Name<input value={identity.name} required minLength={2} maxLength={60} placeholder="Conveyor 05" onChange={(event) => setIdentity({ ...identity, name: event.target.value })} /></label>
            <label>Place<input value={identity.location} required maxLength={60} placeholder="Packing line C" onChange={(event) => setIdentity({ ...identity, location: event.target.value })} /></label>
          </div>
          <section className="machine-writer" aria-label="Write with Groq">
            <header><Sparkles size={15} /><strong>Write it with Groq</strong>{ready !== null && <Badge tone={ready ? "success" : "warning"}>{ready ? "Groq ready" : "Groq key required"}</Badge>}</header>
            <textarea aria-label="Your notes" rows={4} maxLength={12000} value={notes} placeholder="Tell it in your own words, or paste a page of the manual. What does the machine do? How do you set its timer? What usually breaks?" onChange={(event) => setNotes(event.target.value)} />
            {unclear.length > 0 && <div className="machine-unclear"><strong>It would help to add</strong><ul>{unclear.map((item) => <li key={item}>{item}</li>)}</ul></div>}
            <div>
              <Button size="sm" variant="secondary" icon={<Sparkles size={14} />} loading={busy === "draft"} disabled={!ready || !nameReady || !!busy} onClick={() => void draft()}>{details.about || details.guides.length ? "Improve details" : "Write details"}</Button>
              <small>{nameReady ? "Your notes go to Groq. Leave out anything secret." : "Enter the name first."}</small>
            </div>
          </section>
          {notice && <div className="agent-notice mascot-inline-notice" role="status"><FennMascot size={32} expression="success" />{notice}</div>}
          <label>What it does<textarea rows={3} maxLength={600} value={details.about} placeholder="Moves packed boxes from the line to the dock." onChange={(event) => set("about", event.target.value)} /></label>
          <div className="machine-guides">
            <header>
              <div><strong>Simple questions it can answer</strong><small>Like how to set the timer. No ticket is made for these.</small></div>
              <Button size="sm" variant="ghost" icon={<Plus size={14} />} disabled={details.guides.length >= 12} onClick={() => set("guides", [...details.guides, { task: "", steps: "", from_notes: true, checked: true }])}>Add</Button>
            </header>
            {!details.guides.length && <p className="machine-guides-empty"><BookOpen size={15} /> No steps yet. Write one, or let Groq suggest some.</p>}
            {details.guides.map((guide, index) => (
              <article key={index} data-checked={guide.checked}>
                <div><input aria-label={`Question ${index + 1}`} value={guide.task} maxLength={120} placeholder="How to set the timer" onChange={(event) => setGuide(index, { task: event.target.value })} /><Button size="sm" variant="ghost" aria-label={`Remove question ${index + 1}`} icon={<Trash2 size={14} />} onClick={() => set("guides", details.guides.filter((_, position) => position !== index))} /></div>
                <textarea aria-label={`Steps ${index + 1}`} rows={3} value={guide.steps} maxLength={800} placeholder={"1. Hold SET for 2 seconds.\n2. Choose the minutes with the arrows."} onChange={(event) => setGuide(index, { steps: event.target.value })} />
                <footer>
                  <label><input type="checkbox" checked={guide.checked} onChange={(event) => setGuide(index, { checked: event.target.checked })} /> I checked these steps</label>
                  {!guide.checked && <Badge tone="warning">{guide.from_notes ? "From your notes" : "General knowledge, compare with the manual"}</Badge>}
                </footer>
              </article>
            ))}
          </div>
          {LISTS.map((field) => (
            <label key={field.key}>{field.label} <small>{field.hint}</small>
              <textarea rows={field.rows} value={details[field.key].join("\n")} placeholder={field.placeholder} onChange={(event) => set(field.key, event.target.value.split("\n").slice(0, field.most))} />
            </label>
          ))}
        </div>
        <footer className="asset-sheet-footer">
          <span className="machine-foot">{unchecked > 0 ? `${unchecked} unchecked: callers will not hear ${unchecked === 1 ? "it" : "them"}` : <><ShieldCheck size={14} /> Callers hear only this</>}</span>
          <Button size="sm" type="submit" loading={busy === "save"} disabled={!!busy} icon={<Check size={14} />}>{machine ? "Save changes" : "Add machine"}</Button>
        </footer>
      </form>
    </SideSheet>
  );
}
