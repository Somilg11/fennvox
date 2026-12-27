"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, FileText, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/use-voice";
import { LANGUAGES } from "@/lib/board-language";
import type { Machine, MachineDetails, MachineGuide } from "@/lib/machine-file.mjs";
import { useReadOnly } from "./read-only";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { FennMascot } from "./ui/fenn-mascot";
import { Select } from "./ui/select";
import { SideSheet } from "./ui/side-sheet";

const blank: MachineDetails = { model: "", about: "", other_names: [], problems: [], questions: [], guides: [] };
const lines = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);
/** One entry per line, so a list can be pasted in one go. */
const LISTS = [
  { key: "other_names", label: "What workers call it", hint: "One per line, in any language.", placeholder: "badi belt\nबड़ी बेल्ट", rows: 3, most: 8 },
  { key: "problems", label: "Usual problems", hint: "One per line.", placeholder: "Belt slips when overloaded", rows: 3, most: 8 },
  { key: "questions", label: "Ask when it breaks", hint: "One per line. The helper asks the first two before it writes a ticket.", placeholder: "Is the belt still moving?", rows: 2, most: 4 },
] as const;

const MAX_NOTES = 40000;
const MAX_FILE = 10 * 1024 * 1024;
/** Hindi reading also covers the English on a page, so it suits most manuals. */
const MANUAL_LANGUAGES = [{ value: "hi-IN", label: "हिन्दी + English" }, ...LANGUAGES.filter(({ value }) => value !== "hi-IN")];

/** Everything about one machine. Sarvam drafts from the admin's words; only Save stores anything. */
export function MachineSheet({ machine, taken, onSave, ...slide }: {
  machine: Machine | null; taken: (id: string) => boolean; closing: boolean; onClose: () => void; onClosed: () => void; onSave: (machine: Machine) => Promise<string | null>;
}) {
  const [identity, setIdentity] = useState({ asset_id: machine?.asset_id ?? "", name: machine?.name ?? "", location: machine?.location ?? "" });
  const [details, setDetails] = useState<MachineDetails>({ ...blank, ...machine?.details });
  const readOnly = useReadOnly();
  const [notes, setNotes] = useState("");
  const [unclear, setUnclear] = useState<string[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<"manual" | "draft" | "save" | null>(null);
  const [manualLanguage, setManualLanguage] = useState("hi-IN");
  const picker = useRef<HTMLInputElement>(null);
  const open = useRef(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    open.current = true;
    api<{ ready: boolean }>("machines/draft").then((value) => active && setReady(value.ready)).catch(() => active && setReady(false));
    return () => {
      active = false;
      open.current = false;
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
  async function readManual(file: File) {
    setError(null);
    setNotice(null);
    if (file.size > MAX_FILE) return setError("This file is over 10 MB. Send only the pages that matter.");
    setBusy("manual");
    try {
      const { job } = await api<{ job: string }>(`machines/manual?language=${manualLanguage}`, { method: "POST", body: file, timeout: 60000 });
      // Usually a few seconds. A long scan can take minutes.
      for (let tries = 0; open.current && tries < 90; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const result = await api<{ ready: boolean; text?: string; cut?: boolean }>(`machines/manual/${job}`, { timeout: 30000 });
        if (!open.current) return;
        if (!result.ready) continue;
        const joined = [notes.trim(), result.text].filter(Boolean).join("\n\n");
        const cut = result.cut || joined.length > MAX_NOTES;
        setNotes(joined.slice(0, MAX_NOTES));
        setNotice(`${file.name} is in your notes.${cut ? " It was too long, so the end is missing." : ""} Look it over, then write the details.`);
        return;
      }
      if (open.current) setError("Reading takes too long. Try fewer pages.");
    } catch (reason) {
      if (open.current) setError(reason instanceof Error ? reason.message : "Sarvam could not read this file.");
    } finally {
      if (open.current) setBusy(null);
    }
  }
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
      setError(reason instanceof Error ? reason.message : "Sarvam could not write this.");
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
        <fieldset disabled={readOnly} className="asset-sheet-body agent-profile-form">
          {error && <div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={32} expression="alert" />{error}</div>}
          <div className="agent-form-row">
            <label>Machine number<input value={identity.asset_id} disabled={!!machine} required minLength={2} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9 .\/_\-]*" title="Letters, numbers, spaces and - / . _" placeholder="CV-05" onChange={(event) => setIdentity({ ...identity, asset_id: event.target.value.toUpperCase() })} /></label>
            <label>Make and model<input value={details.model} maxLength={80} placeholder="Acme B200" onChange={(event) => set("model", event.target.value)} /></label>
          </div>
          <div className="agent-form-row">
            <label>Name<input value={identity.name} required minLength={2} maxLength={60} placeholder="Conveyor 05" onChange={(event) => setIdentity({ ...identity, name: event.target.value })} /></label>
            <label>Place<input value={identity.location} required maxLength={60} placeholder="Packing line C" onChange={(event) => setIdentity({ ...identity, location: event.target.value })} /></label>
          </div>
          {!readOnly && <section className="machine-writer" aria-label="Write with Sarvam">
            <header><Sparkles size={15} /><strong>Write it with Sarvam</strong>{ready !== null && <Badge tone={ready ? "success" : "warning"}>{ready ? "Sarvam ready" : "Sarvam key required"}</Badge>}</header>
            <div className="machine-manual">
              <input ref={picker} type="file" hidden accept="application/pdf,image/png,image/jpeg" aria-label="Manual file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void readManual(file); }} />
              <Button size="sm" variant="secondary" icon={<FileText size={14} />} loading={busy === "manual"} disabled={!ready || !!busy} onClick={() => picker.current?.click()}>{busy === "manual" ? "Reading…" : "Read a manual"}</Button>
              <Select aria-label="Language of the manual" value={manualLanguage} onValueChange={setManualLanguage} disabled={!ready || !!busy} options={MANUAL_LANGUAGES} />
              <small>PDF or photo, up to 20 pages and 10 MB.</small>
            </div>
            <textarea aria-label="Your notes" rows={4} readOnly={busy === "manual"} maxLength={MAX_NOTES} value={notes} placeholder="Tell it in your own words, or read the manual above. What does the machine do? How do you set its timer? What usually breaks?" onChange={(event) => setNotes(event.target.value)} />
            {unclear.length > 0 && <div className="machine-unclear"><strong>It would help to add</strong><ul>{unclear.map((item) => <li key={item}>{item}</li>)}</ul></div>}
            <div>
              <Button size="sm" variant="secondary" icon={<Sparkles size={14} />} loading={busy === "draft"} disabled={!ready || !nameReady || !!busy} onClick={() => void draft()}>{details.about || details.guides.length ? "Improve details" : "Write details"}</Button>
              <small>{nameReady ? "Your notes go to Sarvam. Leave out anything secret." : "Enter the name first."}</small>
            </div>
          </section>}
          {notice && <div className="agent-notice mascot-inline-notice" role="status"><FennMascot size={32} expression="success" />{notice}</div>}
          <label>What it does<textarea rows={3} maxLength={600} value={details.about} placeholder="Moves packed boxes from the line to the dock." onChange={(event) => set("about", event.target.value)} /></label>
          <div className="machine-guides">
            <header>
              <div><strong>Simple questions it can answer</strong><small>Like how to set the timer. No ticket is made for these.</small></div>
              <Button size="sm" variant="ghost" icon={<Plus size={14} />} disabled={details.guides.length >= 12} onClick={() => set("guides", [...details.guides, { task: "", steps: "", from_notes: true, checked: true }])}>Add</Button>
            </header>
            {!details.guides.length && <p className="machine-guides-empty"><BookOpen size={15} /> No steps yet. Write one, or let Sarvam suggest some.</p>}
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
        </fieldset>
        <footer className="asset-sheet-footer">
          <span className="machine-foot">{readOnly ? "Viewers can look but not change anything" : unchecked > 0 ? `${unchecked} unchecked: callers will not hear ${unchecked === 1 ? "it" : "them"}` : <><ShieldCheck size={14} /> Callers hear only this</>}</span>
          {!readOnly && <Button size="sm" type="submit" loading={busy === "save"} disabled={!!busy} icon={<Check size={14} />}>{machine ? "Save changes" : "Add machine"}</Button>}
        </footer>
      </form>
    </SideSheet>
  );
}
