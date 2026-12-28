"use client";
import { useState, type ReactNode } from "react";
import { Check, ClipboardList, Clock3, Mic, Phone, Languages, RotateCcw, Search, Siren, TriangleAlert, Wrench } from "lucide-react";
import { api } from "@/lib/use-voice";
import { LANGUAGES, useBoardLanguage } from "@/lib/board-language";
import { Button } from "./ui/affect-button";
import { Badge, type BadgeTone } from "./ui/badge";
import { Select } from "./ui/select";
import { FloorHeader } from "./floor-header";
import { FennMascot } from "./ui/fenn-mascot";
import { useRemote } from "./operations-data";
import { useReadOnly } from "./read-only";
import { DictateButton } from "./dictate-button";

export type BoardTicket = {
  id: string;
  asset_id: string;
  asset_name: string | null;
  location: string | null;
  issue: string;
  issue_original?: string;
  urgency: string;
  created: string;
  status: "open" | "done";
  done_at: string | null;
  done_by: string | null;
  done_note: string | null;
  done_note_original?: string;
  raised_by: string | null;
  raised_phone?: string | null;
  may_be_dangerous?: boolean;
};
type Board = { name?: string; phone?: string | null; call_link?: string; can_translate?: boolean; open: BoardTicket[]; done: BoardTicket[] };
const stamp = (value: string) =>
  new Date(value).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function age(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  const days = Math.floor(minutes / 1440);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

const tones: Record<string, BadgeTone> = { critical: "danger", high: "warning", normal: "info", low: "neutral" };

/** A translation can be wrong, so the reported words stay one line below it. */
function Words({ text, original, className, language }: { text: string; original?: string; className: string; language: string }) {
  return (
    <div className={className}>
      <p lang={original ? language : undefined}>{text}</p>
      {original && <small><Languages size={12} aria-label="Reported as" /> {original}</small>}
    </div>
  );
}
function RaisedBy({ ticket }: { ticket: BoardTicket }) {
  if (!ticket.raised_by) return null;
  return (
    <div className="desk-person">
      <i aria-hidden="true">{ticket.raised_by[0].toUpperCase()}</i>
      <span><small>Raised by</small>{ticket.raised_by}</span>
      {ticket.raised_phone && <a href={`tel:${ticket.raised_phone}`}><Phone size={13} /> {ticket.raised_phone}</a>}
    </div>
  );
}
function Machine({ ticket, children }: { ticket: BoardTicket; children: ReactNode }) {
  return (
    <header>
      <span className="desk-tile" data-urgency={ticket.status === "done" ? "done" : ticket.urgency}>
        {ticket.status === "done" ? <Check size={17} /> : <Wrench size={17} />}
      </span>
      <div>
        <h4>{ticket.asset_name || ticket.asset_id}</h4>
        <p><code>{ticket.asset_id}</code>{ticket.location && ` · ${ticket.location}`}</p>
      </div>
      {children}
    </header>
  );
}

/** With a company it is the public, read-only board. Without one it is the signed-in admin's
 * own board, with phone numbers and buttons. The server decides which of the two it sends. */
export function TicketBoard({ company }: { company?: string }) {
  const readOnly = useReadOnly();
  const admin = !company && !readOnly;
  const [language, setLanguage] = useBoardLanguage();
  const inLanguage = language && `?language=${language}`;
  const { data, error, reload, replace } = useRemote<Board>(`${company ? `links/board/${encodeURIComponent(company)}` : "board"}${inLanguage}`, 5000);
  const [query, setQuery] = useState("");
  const [finishing, setFinishing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function change(ticket: BoardTicket, action: "done" | "reopen") {
    setSaving(true);
    setFailure(null);
    try {
      const body = action === "done" ? { note } : undefined;
      replace(await api<Board>(`tickets/${encodeURIComponent(ticket.id)}/${action}${inLanguage}`, { method: "POST", body }));
      setFinishing(null);
      setNote("");
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "The ticket was not changed.");
      reload();
    } finally {
      setSaving(false);
    }
  }
  const header = company && (
    <FloorHeader link={data?.call_link ? { href: `/report/${data.call_link}`, label: "Report a problem", icon: <Mic size={15} /> } : undefined} />
  );
  if (!data)
    return (
      <>{header}<div className="desk-panel desk-empty" role={error ? "alert" : "status"}>
        <FennMascot size={72} expression={error ? "offline" : "loading"} />
        <strong>{error ? "The board is unavailable" : "Loading tickets…"}</strong>
        {error && <p>{error}</p>}
        {error && <Button variant="secondary" onClick={reload}>Try again</Button>}
      </div></>
    );
  const matches = (ticket: BoardTicket) =>
    `${ticket.asset_id} ${ticket.asset_name ?? ""} ${ticket.location ?? ""} ${ticket.issue} ${ticket.issue_original ?? ""} ${ticket.raised_by ?? ""} ${ticket.id}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const open = data.open.filter(matches);
  const done = data.done.filter(matches);
  const urgent = data.open.filter((ticket) => ["critical", "high"].includes(ticket.urgency)).length;
  const oldest = data.open.map((ticket) => ticket.created).sort()[0];
  return (
    <>{header}<div className="desk">
      {company && (
        <div className="desk-title">
          <div><h1>{data.name}</h1><p>Every open machine problem, and what has been fixed.</p></div>
          {data.phone ? <a className="floor-link" href={`tel:${data.phone}`}><Phone size={15} /> {data.phone}</a> : <Badge tone="success" dot live>Live</Badge>}
        </div>
      )}
      {(failure || error) && <p className="desk-notice" role="alert"><FennMascot size={34} expression="alert" />{failure || error}</p>}
      <section className="desk-kpis" aria-label="Board summary">
        {[
          { label: "To fix", value: data.open.length, note: "Open tickets", icon: ClipboardList },
          { label: "Urgent", value: urgent, note: "Critical or high", icon: Siren },
          { label: "Oldest waiting", value: oldest ? age(oldest).replace(" ago", "") : "None", note: "Since it was raised", icon: Clock3 },
          { label: "Fixed", value: `${data.done.length}${data.done.length === 50 ? "+" : ""}`, note: "Marked done by an admin", icon: Check },
        ].map(({ label, value, note, icon: Icon }) => (
          <article key={label}><span><Icon size={14} />{label}</span><strong>{value}</strong><small>{note}</small></article>
        ))}
      </section>
      <div className="desk-columns">
        <section className="desk-panel" aria-labelledby="board-open">
          <header className="desk-panel-head">
            <div><h2 id="board-open">To fix <span>{open.length}</span></h2><p>Most urgent first, then the longest wait.</p></div>
            {data.can_translate && (
              <Select aria-label="Read tickets in" className="desk-language" value={language} onValueChange={setLanguage} options={[{ value: "", label: "As reported" }, ...LANGUAGES]} />
            )}
            <label className="desk-search"><Search size={14} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a machine or problem…" aria-label="Search tickets" /></label>
          </header>
          {!open.length && (
            <div className="desk-empty">
              <FennMascot size={72} expression={query ? "no-results" : "success"} />
              <strong>{query ? "No open ticket matches" : "Nothing to fix right now"}</strong>
              <p>{query ? "Try the machine ID or a word from the problem." : "New tickets appear here on their own."}</p>
            </div>
          )}
          <ul className="desk-tickets">
            {open.map((ticket) => (
              <li key={ticket.id} className="desk-ticket">
                <Machine ticket={ticket}><Badge tone={tones[ticket.urgency] ?? "neutral"} dot>{ticket.urgency[0].toUpperCase() + ticket.urgency.slice(1)}</Badge></Machine>
                <Words className="desk-issue" text={ticket.issue} original={ticket.issue_original} language={language} />
                {ticket.may_be_dangerous && (
                  <p className="desk-danger"><TriangleAlert size={14} aria-hidden="true" /> <span><strong>May be dangerous.</strong> Reported as {ticket.urgency}, but someone could get hurt. Check it first.</span></p>
                )}
                <RaisedBy ticket={ticket} />
                {admin && finishing === ticket.id && (
                  <form
                    className="desk-finish"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void change(ticket, "done");
                    }}
                  >
                    <label>What was fixed? <small>Optional. Everyone can read it.</small>
                      <textarea autoFocus rows={note.length > 60 ? 3 : 1} value={note} maxLength={600} onChange={(event) => setNote(event.target.value)} />
                    </label>
                    <div>
                      <Button type="submit" size="sm" loading={saving} icon={<Check size={14} />}>Mark done</Button>
                      {data.can_translate && <DictateButton onText={(text) => setNote((before) => `${before} ${text}`.trim().slice(0, 600))} onProblem={setFailure} />}
                      <Button size="sm" variant="ghost" onClick={() => setFinishing(null)}>Cancel</Button>
                    </div>
                  </form>
                )}
                <footer>
                  <span><code>{ticket.id}</code> · <time dateTime={ticket.created} title={stamp(ticket.created)}>{age(ticket.created)}</time></span>
                  {admin && finishing !== ticket.id && (
                    <Button size="sm" icon={<Check size={14} />} onClick={() => { setFinishing(ticket.id); setNote(""); }}>Mark done</Button>
                  )}
                </footer>
              </li>
            ))}
          </ul>
        </section>
        <section className="desk-panel" aria-labelledby="board-done">
          <header className="desk-panel-head"><div><h2 id="board-done">Done <span>{done.length}</span></h2><p>The latest 50 repairs.</p></div></header>
          {!done.length && <div className="desk-empty"><FennMascot size={56} expression="ready" /><p>{query ? "No finished ticket matches." : "Finished tickets appear here."}</p></div>}
          <ul className="desk-done">
            {done.map((ticket) => (
              <li key={ticket.id} className="desk-ticket is-done">
                <Machine ticket={ticket}>
                  {admin && <Button size="sm" variant="ghost" aria-label={`Reopen ${ticket.id}`} disabled={saving} icon={<RotateCcw size={14} />} onClick={() => void change(ticket, "reopen")}>Reopen</Button>}
                </Machine>
                <Words className="desk-issue" text={ticket.issue} original={ticket.issue_original} language={language} />
                {ticket.done_note && <Words className="desk-note" text={ticket.done_note} original={ticket.done_note_original} language={language} />}
                <RaisedBy ticket={ticket} />
                <footer><span>Fixed by {ticket.done_by}, {ticket.done_at && stamp(ticket.done_at)}</span></footer>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div></>
  );
}
