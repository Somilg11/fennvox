"use client";
import { FennMascot } from "./ui/fenn-mascot";

import { useEffect, useState } from "react";
import { ArrowDownToLine, ChevronRight, Clock3, RefreshCw, Search, ShieldOff, Ticket, Wrench } from "lucide-react";
import { api } from "@/lib/use-voice";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { Select } from "./ui/select";
import { duration, exportJson } from "./operations-data";
import type { TraceEvent } from "./session-trace";

type Outcome = "ticket_created" | "blocked" | "draft_pending" | "existing_ticket" | "failed" | "lookup_only" | "reported" | "no_activity" | "unknown" | "conversation";
export type SessionRecord = {
  id: string; started: string; ended: string | null; provider: string; model: string; agent_asset_name?: string; agent_asset_mode?: string;
  caller_name: string | null; caller_phone: string | null;
  title: string; first_report: string | null; issue: string | null; asset_id: string | null; asset_name: string | null; asset_verified: boolean;
  reported_urgency: string | null; language: string | null; outcome: Outcome; duration_seconds: number | null;
  last_activity: string; counts: { messages: number; user_turns: number; tool_calls: number; blocked_actions: number; failures: number; completed_turns: number };
  timing: { stt_ms: number | null; llm_ms: number | null; tts_ms: number | null; first_audio_ms: number | null };
  ticket: { id: string; asset_id: string; issue: string; urgency: string; created: string } | null;
  draft: { id: string; presented: number; issue: string; asset_id: string; urgency: string } | null;
  blocked_actions: { name: string; reason: string | null; at: string }[];
};
type Detail = { session: SessionRecord; events: TraceEvent[]; event_limit: number };
const outcomes: Record<Outcome, string> = { ticket_created:"Ticket created", blocked:"Action blocked", draft_pending:"Draft awaiting review", existing_ticket:"Existing ticket found", failed:"Needs attention", lookup_only:"Equipment checked", reported:"Report captured", no_activity:"No conversation", unknown:"Unknown outcome", conversation:"Conversation completed" };
const languages: Record<string,string> = { "en-IN":"English", "hi-IN":"हिन्दी · Hindi", hinglish:"Hinglish" };
const toolNames: Record<string,string> = { lookup_equipment:"Look up equipment",list_existing_tickets:"Check existing tickets",draft_ticket:"Prepare ticket draft",create_ticket:"Create maintenance ticket" };
const stamp = (value:string) => new Date(value).toLocaleString([], { month:"short",day:"numeric",hour:"2-digit",minute:"2-digit" });
const elapsed = (value:number|null) => value === null ? "Duration unavailable" : duration(value * 1000);
const tone = (outcome:Outcome) => outcome === "ticket_created" ? "success" : outcome === "blocked" || outcome === "failed" ? "warning" : "neutral";
function groups(events:TraceEvent[]) {
  const turns: { at:string; messages:TraceEvent[]; actions:TraceEvent[]; metrics:TraceEvent | null }[] = [];
  for (const event of events) {
    if (event.kind === "transcript" && event.data.role === "user") turns.push({ at:event.at,messages:[],actions:[],metrics:null });
    if (!["transcript","tool","turn","failure","interruption"].includes(event.kind)) continue;
    if (!turns.length) turns.push({ at:event.at,messages:[],actions:[],metrics:null });
    const current=turns[turns.length-1];
    if (event.kind === "transcript") current.messages.push(event);
    else if (event.kind === "turn") current.metrics=event;
    else current.actions.push(event);
  }
  return turns;
}
function Action({ event }: { event:TraceEvent }) {
  const result = event.data.result as Record<string,unknown> | undefined;
  const error = typeof result?.error === "string" ? result.error : null;
  const blocked = result?.error_code === "policy_blocked" || error?.toLowerCase().includes("disabled by local policy");
  const outcome = String(result?.outcome || event.data.outcome || (event.data.name === "lookup_equipment" && Array.isArray(result?.equipment) ? result.equipment.length === 0 ? "not_found" : result.equipment.length > 1 ? "ambiguous" : "found" : ""));
  const message = blocked ? "Blocked by the rules. An admin can change them." : error || (outcome === "not_found" ? "No matching equipment. Ask for the asset ID again." : outcome === "ambiguous" ? "Multiple matches. An exact asset is needed." : ["verified","found"].includes(outcome) ? "Equipment identity verified from local records." : event.kind === "failure" ? `Response stopped: ${String(event.data.code || "Unknown error")}` : event.kind === "interruption" ? "Caller interrupted; previous response cancelled." : "Result recorded below.");
  return <details className={`history-action ${blocked || error ? "is-warning" : ""}`}><summary>{blocked ? <ShieldOff size={13}/> : <Wrench size={13}/>}<span>{toolNames[String(event.data.name)] || (event.kind === "failure" ? "Response error" : event.kind === "interruption" ? "Interruption" : String(event.data.name || event.kind))}</span><small>{blocked ? "Blocked" : error ? "Failed" : outcome === "not_found" ? "Not found" : outcome === "ambiguous" ? "Needs clarification" : "Recorded"}</small><ChevronRight size={12}/></summary><p>{message}</p>{event.data.arguments !== undefined && <div><strong>Requested details</strong><pre>{JSON.stringify(event.data.arguments,null,2)}</pre></div>}{result && <div><strong>Stored result</strong><pre>{JSON.stringify(result,null,2)}</pre></div>}</details>;
}

export function SessionHistory({ initialSessionId = null }: { initialSessionId?:string|null }) {
  const [records,setRecords] = useState<SessionRecord[]|null>(null);
  const [selected,setSelected] = useState<string|null>(initialSessionId);
  const [detail,setDetail] = useState<Detail|null>(null);
  const [error,setError] = useState<string|null>(null);
  const [detailError,setDetailError] = useState<string|null>(null);
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("all");
  const [revision,setRevision] = useState(0);
  useEffect(()=>{
    let active=true;
    api<SessionRecord[]>("sessions").then(value=>{if(active){setRecords(value);setError(null);setSelected(previous=>previous||value[0]?.id||null);}}).catch((failure:unknown)=>{if(active)setError(failure instanceof Error ? failure.message : "Session history unavailable");});
    return ()=>{active=false;};
  },[revision]);
  useEffect(()=>{
    if(!selected)return;
    let active=true;
    api<Detail>(`sessions/${encodeURIComponent(selected)}`).then(value=>{if(active){setDetail(value);setDetailError(null);}}).catch((failure:unknown)=>{if(active)setDetailError(failure instanceof Error ? failure.message : "Session details unavailable");});
    return ()=>{active=false;};
  },[selected,revision]);
  const visible=(records||[]).filter(row=>(filter==="all"||row.outcome===filter)&&`${row.title} ${row.caller_name||""} ${row.caller_phone||""} ${row.first_report||""} ${row.asset_id||""} ${row.provider} ${row.id}`.toLowerCase().includes(query.toLowerCase()));
  const active=detail?.session.id===selected?detail:null;
  return <section className="session-history operations-view" aria-label="Incident conversation history">
    <div className="history-toolbar"><label><Search size={14}/><input aria-label="Search session history" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search issue, asset or session…"/></label><Select aria-label="Filter session outcome" value={filter} onValueChange={setFilter} options={[{value:"all",label:"All outcomes"},...Object.entries(outcomes).map(([value,label])=>({value,label}))]}/><Button size="sm" variant="ghost" icon={<RefreshCw size={13}/>} onClick={()=>setRevision(value=>value+1)}>Refresh</Button></div>
    <div className="history-master-detail">
      <aside className="history-session-list"><header><span>Conversations</span><small>{records?`${visible.length} of ${records.length}`:"Loading"}</small></header>
        {error&&<div className="history-empty" role="alert"><FennMascot size={58} expression="alert"/>{error}</div>}
        {!records&&!error&&<><div className="history-empty" role="status"><FennMascot size={44} expression="loading"/> Loading conversations…</div>{Array.from({length:2},(_,index)=><div className="history-list-skeleton" key={index}><i/><i/><i/></div>)}</>}
        {records&&!visible.length&&<div className="history-empty"><FennMascot size={56} expression={records.length?"no-results":"ready"}/><strong>{records.length?"No matching conversations":"No conversations yet"}</strong><p>{records.length?"Try another issue, asset or outcome.":"Calls appear here after a worker reports a problem."}</p></div>}
        {visible.map(row=><button type="button" key={row.id} aria-pressed={selected===row.id} className={selected===row.id?"is-selected":""} onClick={()=>{setSelected(row.id);setDetailError(null);}}><div className="history-list-meta"><time>{stamp(row.started)}</time><span>{elapsed(row.duration_seconds)}</span></div><h3>{row.title}</h3><div className="history-list-context"><span>{row.agent_asset_mode==="conversation"?row.agent_asset_name||"Custom agent":row.asset_id||"Equipment not identified"}</span><span>{row.language?languages[row.language]||row.language:"Language unknown"}</span></div><div className="history-list-status"><Badge tone={tone(row.outcome)}>{outcomes[row.outcome]||"Unknown outcome"}</Badge><small>{row.counts.tool_calls} actions · {row.counts.user_turns} reports</small></div></button>)}
      </aside>
      <div className="history-session-detail">
        {!selected&&<div className="history-empty"><FennMascot size={66} expression="searching"/><strong>Select a conversation</strong><p>See what was reported, checked, blocked or confirmed.</p></div>}
        {selected&&!active&&!detailError&&<div className="history-detail-skeleton"><i/><i/><i/><i/></div>}
        {detailError&&<div className="history-empty" role="alert"><FennMascot size={58} expression="alert"/>{detailError}<Button size="sm" onClick={()=>setRevision(value=>value+1)}>Retry</Button></div>}
        {active&&<><header className="history-detail-header"><div><Badge tone={tone(active.session.outcome)}>{outcomes[active.session.outcome]}</Badge><h2>{active.session.title}</h2>{active.session.caller_name&&<p>{active.session.caller_name}{active.session.caller_phone&&<> · <a href={`tel:${active.session.caller_phone}`}>{active.session.caller_phone}</a></>}</p>}<p>{stamp(active.session.started)} · {elapsed(active.session.duration_seconds)} · {active.session.language?languages[active.session.language]||active.session.language:"Language unknown"}</p></div><Button size="sm" variant="ghost" icon={<ArrowDownToLine size={13}/>} onClick={()=>exportJson(active,`fennvox-session-${active.session.id.slice(0,8)}.json`)}>Export</Button></header>
          <div className="history-detail-facts"><span><strong>{active.session.agent_asset_mode==="conversation"?active.session.agent_asset_name:active.session.asset_id||"Not identified"}</strong>{active.session.agent_asset_mode==="conversation"?"Agent asset":"Equipment"}{active.session.asset_id&&!active.session.asset_verified?" (reported, unverified)":""}</span><span><strong>{active.session.provider||"Unknown"}</strong>{active.session.model||"Model unknown"}</span><span><strong>{active.session.counts.tool_calls}</strong>Recorded actions</span><span><strong>{active.session.reported_urgency||"Not reported"}</strong>Reported urgency</span></div>
          {active.session.blocked_actions.length>0&&<div className="history-policy-notice"><FennMascot size={40} expression="locked"/><div><strong>{active.session.blocked_actions.length} action{active.session.blocked_actions.length===1?"":"s"} blocked by policy</strong><p>The assistant could not proceed. No permission was changed. Review <a href="/admin?view=permissions">Permissions</a> before retrying.</p></div></div>}
          {active.session.draft&&<details className="history-ticket history-draft"><summary><Ticket size={14}/><strong>Draft awaiting review</strong><span>Not confirmed</span><ChevronRight size={12}/></summary><p>{active.session.draft.asset_id} · {active.session.draft.urgency} · {active.session.draft.issue}</p><p>Return to a live report to review and confirm. This record is not a created ticket.</p></details>}{active.session.ticket&&<details id="history-ticket" className="history-ticket"><summary><Ticket size={14}/><strong>{active.session.ticket.id}</strong><span>{active.session.outcome==="ticket_created"?"Confirmed ticket":"Linked existing ticket"}</span><ChevronRight size={12}/></summary><p>{active.session.ticket.asset_id} · {active.session.ticket.urgency} · {active.session.ticket.issue}</p><time>Created {stamp(active.session.ticket.created)}</time></details>}
          <div className="history-timing"><span><Clock3 size={12}/>Recorded turn averages</span>{([['stt_ms','STT'],['llm_ms','Decision'],['tts_ms','Speech'],['first_audio_ms','First audio']] as const).map(([key,label])=><div key={key}><small>{label}</small><strong>{active.session.timing[key]===null?"Not reported":duration(active.session.timing[key]!)}</strong></div>)}</div>
          <div className="history-turns">{groups(active.events).map((turn,index)=><article className="history-turn" key={`${turn.at}-${index}`}><header><span>Report {index+1}</span><time>{new Date(turn.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})}</time></header>{turn.messages.map(event=><div key={event.id} className={`history-dialogue ${event.data.role==="user"?"is-user":"is-assistant"}`}><strong>{event.data.role==="user"?"Caller":"fennvox"}</strong><p>{String(event.data.text||"")}</p></div>)}{turn.actions.length>0&&<div className="history-turn-actions">{turn.actions.map(event=><Action key={event.id} event={event}/>)}</div>}{turn.metrics&&<small className="history-turn-timing">{["stt_ms","llm_ms","tts_ms"].filter(key=>typeof turn.metrics!.data[key]==="number").map(key=>`${key.replace('_ms','').toUpperCase()} ${duration(turn.metrics!.data[key] as number)}`).join(" · ")}</small>}</article>)}{!groups(active.events).length&&<div className="history-empty"><FennMascot size={52} expression="no-results"/>No dialogue or actions were recorded in this session.</div>}</div>
          <details className="history-raw"><summary>Advanced: raw chronological events ({active.events.length})</summary><p>Server order. Prepared speech does not prove it was heard. Up to {active.event_limit} events.</p><pre>{JSON.stringify(active.events,null,2)}</pre></details>
          <footer className="history-detail-footnote">Session {active.session.id} · {active.session.ended?"Session ended":"No end timestamp recorded"}. Unknown values are not inferred from current settings.</footer>
        </>}
      </div>
    </div>
  </section>;
}
