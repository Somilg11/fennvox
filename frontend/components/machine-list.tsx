"use client";
import { useState } from "react";
import { BookOpen, Download, Edit3, Factory, FileSpreadsheet, MapPin, MessageCircleQuestion, Plus, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/use-voice";
import type { Machine } from "@/lib/machine-file.mjs";
import { MachineImport, downloadMachines } from "./machine-import";
import { MachineSheet } from "./machine-sheet";
import { useRemote } from "./operations-data";
import { useReadOnly } from "./read-only";
import { RemoteState } from "./remote-state";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { FennMascot } from "./ui/fenn-mascot";
import { SideSheet } from "./ui/side-sheet";

type Saved = { added: number; updated: number; machines: Machine[] };
const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;
const checkedGuides = (machine: Machine) => machine.details?.guides?.filter((guide) => guide.checked).length ?? 0;
/** The server compares numbers the same way: marks and spaces do not count. */
const key = (id: string) => id.toLowerCase().replace(/[\s\-_/.]+/g, "");

/** The machines a caller can report or ask about. Removing one keeps its past tickets. */
export function MachineList() {
  const { data, error, reload, replace } = useRemote<Machine[]>("machines");
  const [sheet, setSheet] = useState<{ kind: "edit"; machine: Machine | null } | { kind: "import" } | { kind: "remove"; machine: Machine } | null>(null);
  const readOnly = useReadOnly();
  const [closing, setClosing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  function open(next: typeof sheet) {
    setNotice(null);
    setFailure(null);
    setClosing(false);
    setSheet(next);
  }
  const slide = { closing, onClose: () => setClosing(true), onClosed: () => setSheet(null) };
  /** Returns what went wrong, or null once the change is stored and the sheet can close. */
  async function change(work: () => Promise<{ machines: Machine[]; notice: string }>) {
    setBusy(true);
    setFailure(null);
    try {
      const result = await work();
      replace(result.machines);
      setNotice(result.notice);
      setClosing(true);
      return null;
    } catch (reason) {
      const problem = reason instanceof Error ? reason.message : "The list was not changed.";
      setFailure(problem);
      return problem;
    } finally {
      setBusy(false);
    }
  }
  const save = (machines: Machine[]) =>
    change(async () => {
      const saved = await api<Saved>("machines", { method: "POST", body: { machines }, timeout: 30000 });
      return { machines: saved.machines, notice: `${saved.added} added, ${saved.updated} updated.` };
    });
  if (!data) return <RemoteState title="Machines" error={error} onRetry={reload} />;
  const machines = data.filter((machine) =>
    [machine.asset_id, machine.name, machine.location, machine.details?.model ?? "", ...(machine.details?.other_names ?? [])]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const described = data.filter((machine) => machine.details?.about || checkedGuides(machine)).length;
  return (
    <div className="agent-assets-view">
      <section className="agent-assets-intro">
        <div className="asset-hero-copy">
          <span className="asset-hero-icon"><Factory size={24} /></span>
          <div><h2>Teach the helper your machines</h2><p>Add the number, model and its manual. Sarvam drafts the rest, you check it, and workers get answers on the call.</p></div>
        </div>
        {!readOnly && <div className="machine-actions">
          <Button size="sm" variant="secondary" icon={<FileSpreadsheet size={15} />} onClick={() => open({ kind: "import" })}>Import list</Button>
          <Button size="sm" icon={<Plus size={15} />} onClick={() => open({ kind: "edit", machine: null })}>Add machine</Button>
        </div>}
      </section>
      {(!sheet || closing) && notice && <div className="agent-notice mascot-inline-notice" role="status"><FennMascot size={36} expression="saved" />{notice}</div>}
      {!sheet && (failure || error) && <div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={34} expression="alert" />{failure || error}</div>}
      <section className="agent-catalog">
        <div className="agent-library-toolbar">
          <div><h3>Machines on the floor</h3><p>{count(data.length, "machine")} · {described} with details</p></div>
          <div className="machine-actions">
            <Button size="sm" variant="ghost" icon={<Download size={14} />} disabled={!data.length} onClick={() => downloadMachines(data, "machines.csv")}>Export</Button>
            <label className="agent-search"><Search size={15} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search machines…" aria-label="Search machines" /></label>
          </div>
        </div>
        <div className="agent-card-grid machine-grid">
          {machines.map((machine) => {
            const guides = checkedGuides(machine);
            const waiting = (machine.details?.guides?.length ?? 0) - guides;
            return (
              <article className="agent-asset-card" key={machine.asset_id}>
                <div className="agent-card-top">
                  <span className="agent-card-icon category-factory"><Factory size={20} /></span>
                  {waiting ? <Badge tone="warning">{waiting} to check</Badge> : machine.details?.about || guides ? <Badge tone="success">Helper knows it</Badge> : <Badge>Needs details</Badge>}
                </div>
                <h3>{machine.name}</h3>
                <span className="machine-number"><code>{machine.asset_id}</code>{machine.details?.model && ` · ${machine.details.model}`}</span>
                <p>{machine.details?.about || "The helper knows only its name and place. Add details so it can answer questions."}</p>
                <div className="agent-card-meta"><span><MapPin size={12} />{machine.location}</span><span><BookOpen size={12} />{count(guides, "answer")}</span><span><MessageCircleQuestion size={12} />{count(machine.details?.questions?.length ?? 0, "question")}</span></div>
                <div className="agent-card-actions">
                  <Button size="sm" variant="secondary" icon={<Edit3 size={14} />} aria-label={`${readOnly ? "View" : "Edit"} ${machine.asset_id}`} onClick={() => open({ kind: "edit", machine })}>{readOnly ? "View details" : machine.details?.about ? "Edit details" : "Add details"}</Button>
                  {!readOnly && <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} aria-label={`Remove ${machine.asset_id}`} onClick={() => open({ kind: "remove", machine })} />}
                </div>
              </article>
            );
          })}
          {!machines.length && query.trim() && <div className="agent-filter-empty"><FennMascot size={60} expression="no-results" /><strong>No machine matches</strong><p>Try its number, name, model or place.</p><Button size="sm" variant="ghost" onClick={() => setQuery("")}>Clear search</Button></div>}
          {!query.trim() && !readOnly && <button type="button" className="agent-new-card" onClick={() => open({ kind: "edit", machine: null })}><FennMascot size={64} expression="welcome" /><strong>Add a machine</strong><span>Number, model and a few words.</span></button>}
        </div>
      </section>
      {sheet?.kind === "edit" && (
        <MachineSheet machine={sheet.machine} taken={(id) => data.some((machine) => key(machine.asset_id) === key(id))} {...slide} onSave={(machine) => save([machine])} />
      )}
      {sheet?.kind === "import" && (
        <SideSheet title="Import machines" subtitle="From Excel, CSV or copied cells. You see everything before it is saved." busy={busy} {...slide}>
          <div className="asset-sheet-body">
            {failure && <div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={32} expression="alert" />{failure}</div>}
            <MachineImport existing={data} busy={busy} onSave={save} />
          </div>
        </SideSheet>
      )}
      {sheet?.kind === "remove" && (
        <SideSheet title="Remove this machine?" subtitle="Callers will no longer be able to report it." busy={busy} {...slide}>
          <div className="asset-sheet-body">
            <div className="delete-asset-warning"><FennMascot size={50} expression="alert" /><div><strong>{sheet.machine.name}, {sheet.machine.asset_id}</strong><p>Its details are deleted. Tickets and calls about it stay. This cannot be undone.</p></div></div>
            {failure && <div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={34} expression="alert" />{failure}</div>}
          </div>
          <footer className="asset-sheet-footer">
            <Button size="sm" variant="ghost" disabled={busy} onClick={slide.onClose}>Cancel</Button>
            <Button size="sm" variant="destructive" icon={<Trash2 size={14} />} loading={busy} onClick={() => void change(async () => ({ machines: await api<Machine[]>(`machines/${encodeURIComponent(sheet.machine.asset_id)}`, { method: "DELETE" }), notice: `${sheet.machine.name} removed.` }))}>Remove</Button>
          </footer>
        </SideSheet>
      )}
    </div>
  );
}
