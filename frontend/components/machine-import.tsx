"use client";
import { useRef, useState } from "react";
import { ClipboardPaste, Download, FileSpreadsheet, Upload } from "lucide-react";
import {
  guessColumns, machinesToCsv, parseTable, readMachineFile, readMachines,
  type Machine, type MachineField, type MachineLayout,
} from "@/lib/machine-file.mjs";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { Select } from "./ui/select";

const FIELDS: { id: MachineField; label: string }[] = [
  { id: "asset_id", label: "Machine ID" },
  { id: "name", label: "Name" },
  { id: "location", label: "Place" },
  { id: "model", label: "Make and model" },
  { id: "about", label: "Description" },
];
export function downloadMachines(machines: Machine[], name: string) {
  // The mark at the start makes Excel read Hindi names correctly.
  const url = URL.createObjectURL(new Blob(["\uFEFF", machinesToCsv(machines)], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Load a whole list at once. Nothing is saved until the admin has seen what was understood. */
export function MachineImport({ existing, busy, onSave }: { existing: Machine[]; busy: boolean; onSave: (machines: Machine[]) => Promise<boolean> }) {
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<string[][] | null>(null);
  const [layout, setLayout] = useState<MachineLayout | null>(null);
  const [source, setSource] = useState("");
  const [pasting, setPasting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function show(next: string[][], name: string) {
    if (!next.length) return setError("There are no rows in this list.");
    setError(null);
    setSource(name);
    setRows(next);
    setLayout(guessColumns(next));
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      show(await readMachineFile(file), file.name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This file could not be read.");
    }
  }
  const close = () => {
    setRows(null);
    setPasting(false);
  };
  if (!rows || !layout)
    return (
      <div
        className="desk-drop"
        data-dragging={dragging}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); void load(event.dataTransfer.files[0]); }}
      >
        <span className="desk-tile"><FileSpreadsheet size={18} /></span>
        <div>
          <strong>Drop your Excel or CSV file here</strong>
          <p>It needs machine IDs; name, place, model and description help. Known IDs are updated.</p>
        </div>
        <input ref={input} type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" hidden aria-label="Machine list file" onChange={(event) => { void load(event.target.files?.[0]); event.target.value = ""; }} />
        <div className="desk-actions">
          <Button size="sm" icon={<Upload size={14} />} onClick={() => input.current?.click()}>Choose file</Button>
          <Button size="sm" variant="secondary" icon={<ClipboardPaste size={14} />} aria-expanded={pasting} onClick={() => setPasting(!pasting)}>Paste rows</Button>
          <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => downloadMachines([{ asset_id: "CV-05", name: "Conveyor 05", location: "Packing line C", details: { model: "Acme B200", about: "Moves boxes from packing to the dock." } }], "machine-list-template.csv")}>Template</Button>
        </div>
        {error && <p className="desk-notice" role="alert">{error}</p>}
        {pasting && (
          <form className="desk-paste" onSubmit={(event) => { event.preventDefault(); show(parseTable(String(new FormData(event.currentTarget).get("rows"))), "Pasted rows"); }}>
            <label>Copy the cells in Excel or Google Sheets and paste them here.
              <textarea name="rows" rows={5} autoFocus required placeholder={"Machine ID\tName\tPlace\nCV-05\tConveyor 05\tPacking line C"} />
            </label>
            <Button type="submit" size="sm">Check rows</Button>
          </form>
        )}
      </div>
    );
  const width = Math.max(...rows.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index) => ({
    value: String(index),
    label: (layout.hasHeadings && rows[0][index]) || `Column ${index + 1}`,
  }));
  const { machines, problems } = readMachines(rows, layout, existing);
  const updates = machines.filter((machine) => machine.known).length;
  return (
    <div className="desk-preview">
      <div className="desk-preview-head">
        <span className="desk-tile"><FileSpreadsheet size={18} /></span>
        <div><strong>{source}</strong><p>Check that each column is right. Nothing is saved yet.</p></div>
        <Badge tone="success">{machines.length - updates} new</Badge>
        {updates > 0 && <Badge tone="info">{updates} updated</Badge>}
        {problems.length > 0 && <Badge tone="warning">{problems.length} skipped</Badge>}
      </div>
      <div className="desk-mapping">
        {FIELDS.map((field) => (
          <div key={field.id}>
            <span>{field.label}</span>
            <Select
              aria-label={`Column for ${field.label}`}
              value={String(layout.columns[field.id])}
              onValueChange={(value) => setLayout({ ...layout, columns: { ...layout.columns, [field.id]: Number(value) } })}
              options={[{ value: "-1", label: "Not in this list" }, ...columns]}
            />
          </div>
        ))}
        <label className="desk-check">
          <input type="checkbox" checked={layout.hasHeadings} onChange={(event) => setLayout({ ...layout, hasHeadings: event.target.checked })} /> First row is headings
        </label>
      </div>
      {machines.length > 0 && (
        <div className="desk-table" tabIndex={0} role="region" aria-label="Machines to save">
          <table>
            <thead><tr>{FIELDS.map((field) => <th key={field.id}>{field.label}</th>)}<th>Result</th></tr></thead>
            <tbody>
              {machines.slice(0, 50).map((machine) => (
                <tr key={machine.asset_id}><td><code>{machine.asset_id}</code></td><td>{machine.name}</td><td>{machine.location}</td><td>{machine.details?.model}</td><td>{machine.details?.about}</td><td>{machine.known ? "Update" : "Add"}</td></tr>
              ))}
            </tbody>
          </table>
          {machines.length > 50 && <p>And {machines.length - 50} more.</p>}
        </div>
      )}
      {problems.length > 0 && (
        <details className="desk-problems" open={!machines.length}>
          <summary>{problems.length} {problems.length === 1 ? "row is" : "rows are"} skipped</summary>
          <ul>{problems.slice(0, 50).map((problem) => <li key={problem.line}>Row {problem.line}{problem.id && `, ${problem.id}`}: {problem.reason}</li>)}</ul>
        </details>
      )}
      <div className="desk-actions">
        <Button
          size="sm"
          loading={busy}
          disabled={!machines.length}
          onClick={async () => {
            if (await onSave(machines.map(({ asset_id, name, location, details }) => ({ asset_id, name, location, details })))) close();
          }}
        >
          {`Save ${machines.length} ${machines.length === 1 ? "machine" : "machines"}`}
        </Button>
        <Button size="sm" variant="ghost" onClick={close}>Cancel</Button>
      </div>
    </div>
  );
}
