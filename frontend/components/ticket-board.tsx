"use client";
import { useState } from "react";
import { Check, Phone, RotateCcw } from "lucide-react";
import { api } from "@/lib/use-voice";
import { FennMascot } from "./ui/fenn-mascot";
import { useRemote } from "./operations-data";

export type BoardTicket = {
  id: string;
  asset_id: string;
  asset_name: string | null;
  location: string | null;
  issue: string;
  urgency: string;
  created: string;
  status: "open" | "done";
  done_at: string | null;
  done_by: string | null;
  done_note: string | null;
  raised_by: string | null;
  raised_phone?: string | null;
};
type Board = { company: string; open: BoardTicket[]; done: BoardTicket[] };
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

function RaisedBy({ ticket }: { ticket: BoardTicket }) {
  if (!ticket.raised_by) return null;
  return (
    <p className="ticket-caller">
      Raised by {ticket.raised_by}
      {ticket.raised_phone && <a href={`tel:${ticket.raised_phone}`}><Phone size={14} /> {ticket.raised_phone}</a>}
    </p>
  );
}

/** With a company it is the public, read-only board. Without one it is the signed-in admin's
 * own board, with phone numbers and buttons. The server decides which of the two it sends. */
export function TicketBoard({ company }: { company?: string }) {
  const admin = !company;
  const { data, error, reload, replace } = useRemote<Board>(company ? `companies/${encodeURIComponent(company)}/board` : "board", 5000);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function change(ticket: BoardTicket, action: "done" | "reopen") {
    setSaving(true);
    setFailure(null);
    try {
      const body = action === "done" ? { note } : undefined;
      replace(await api<Board>(`tickets/${encodeURIComponent(ticket.id)}/${action}`, { method: "POST", body }));
      setFinishing(null);
      setNote("");
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "The ticket was not changed.");
      reload();
    } finally {
      setSaving(false);
    }
  }
  if (!data)
    return (
      <div className="board-empty" role={error ? "alert" : "status"}>
        <FennMascot size={64} expression={error ? "offline" : "loading"} />
        <p>{error || "Loading tickets…"}</p>
        {error && <button type="button" className="ink-button" onClick={reload}>Try again</button>}
      </div>
    );
  return (
    <>
      {company && <h1>{data.company}</h1>}
      {(failure || error) && <p className="board-notice" role="alert">{failure || error}</p>}
      <div className="board">
        <section aria-labelledby="board-open">
          <h2 id="board-open">To fix <span>{data.open.length}</span></h2>
          {!data.open.length && (
            <div className="board-empty"><FennMascot size={64} expression="success" /><p>Nothing to fix right now.</p></div>
          )}
          <ul>
            {data.open.map((ticket) => (
              <li key={ticket.id} className="ticket" data-urgency={ticket.urgency}>
                <header>
                  <strong>{ticket.asset_name || ticket.asset_id}</strong>
                  <span className="ticket-urgency">{ticket.urgency}</span>
                </header>
                <p className="ticket-place">{ticket.asset_id}{ticket.location && ` · ${ticket.location}`}</p>
                <p className="ticket-issue">{ticket.issue}</p>
                <RaisedBy ticket={ticket} />
                <footer>
                  <span>{ticket.id}</span>
                  <time dateTime={ticket.created} title={stamp(ticket.created)}>{age(ticket.created)}</time>
                </footer>
                {admin && (finishing === ticket.id ? (
                  <form
                    className="ticket-finish"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void change(ticket, "done");
                    }}
                  >
                    <label>
                      What was fixed? <small>Optional. Everyone can read it.</small>
                      <input autoFocus value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
                    </label>
                    <div>
                      <button type="submit" className="ink-button filled" disabled={saving}><Check size={16} /> {saving ? "Saving…" : "Mark done"}</button>
                      <button type="button" className="ink-button" onClick={() => setFinishing(null)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <button type="button" className="ink-button filled ticket-done" onClick={() => { setFinishing(ticket.id); setNote(""); }}>
                    <Check size={16} /> Mark done
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="board-done">
          <h2 id="board-done">Done <span>{data.done.length}{data.done.length === 50 && "+"}</span></h2>
          {!data.done.length && <div className="board-empty"><p>Finished tickets appear here.</p></div>}
          <ul>
            {data.done.map((ticket) => (
              <li key={ticket.id} className="ticket is-done">
                <header>
                  <strong>{ticket.asset_name || ticket.asset_id}</strong>
                  <Check size={20} strokeWidth={3} aria-hidden="true" />
                </header>
                <p className="ticket-place">{ticket.asset_id}{ticket.location && ` · ${ticket.location}`}</p>
                <p className="ticket-issue">{ticket.issue}</p>
                <RaisedBy ticket={ticket} />
                {ticket.done_note && <p className="ticket-note">{ticket.done_note}</p>}
                <footer>
                  <span>{ticket.id}</span>
                  <span>{ticket.done_by}, {ticket.done_at && stamp(ticket.done_at)}</span>
                </footer>
                {admin && (
                  <button type="button" className="ticket-reopen" disabled={saving} onClick={() => void change(ticket, "reopen")}>
                    <RotateCcw size={14} /> Reopen
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
