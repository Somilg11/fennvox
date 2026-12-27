"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/use-voice";
import { useRemote } from "./operations-data";
import { RemoteState } from "./remote-state";

type Machine = { asset_id: string; name: string; location: string };

/** The machines a caller can report. Removing one keeps its past tickets. */
export function MachineList() {
  const { data, error, reload, replace } = useRemote<Machine[]>("machines");
  const [removing, setRemoving] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(work: () => Promise<Machine[]>) {
    setBusy(true);
    setFailure(null);
    try {
      replace(await work());
      return true;
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "The list was not changed.");
      return false;
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }
  if (!data) return <RemoteState title="Machines" error={error} onRetry={reload} />;
  return (
    <div className="machines">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = Object.fromEntries(new FormData(form));
          if (await save(() => api<Machine[]>("machines", { method: "POST", body }))) form.reset();
        }}
      >
        <label>ID <input name="asset_id" placeholder="CV-05" required minLength={2} maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9 \-]*" title="Letters, numbers, spaces and dashes" /></label>
        <label>Name <input name="name" placeholder="Conveyor 05" required minLength={2} maxLength={60} /></label>
        <label>Place <input name="location" placeholder="Packing line C" required maxLength={60} /></label>
        <button type="submit" className="ink-button filled" disabled={busy}><Plus size={16} /> Add machine</button>
      </form>
      <p className="machines-hint">Short IDs like CV-05 are the easiest to say on a call.</p>
      {(failure || error) && <p className="board-notice" role="alert">{failure || error}</p>}
      <ul>
        {data.map((machine) => (
          <li key={machine.asset_id}>
            <strong>{machine.asset_id}</strong>
            <span>{machine.name}</span>
            <span>{machine.location}</span>
            {removing === machine.asset_id ? (
              <div>
                <button type="button" className="ink-button" disabled={busy} onClick={() => void save(() => api<Machine[]>(`machines/${encodeURIComponent(machine.asset_id)}`, { method: "DELETE" }))}>Remove</button>
                <button type="button" className="ink-button" onClick={() => setRemoving(null)}>Keep</button>
              </div>
            ) : (
              <button type="button" className="machine-remove" aria-label={`Remove ${machine.asset_id}`} onClick={() => setRemoving(machine.asset_id)}><Trash2 size={17} /></button>
            )}
          </li>
        ))}
      </ul>
      {!data.length && <p className="board-empty">No machines yet. Add one so workers can report it.</p>}
    </div>
  );
}
