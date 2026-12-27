"use client";
import { FennMascot } from "./ui/fenn-mascot";

import { useId, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ClipboardList, Copy, Download, Gauge, Mic, RefreshCw, Search, ShieldAlert, Ticket, Wrench } from "lucide-react";
import { Button } from "./ui/affect-button";
import { Select } from "./ui/select";
import { useRemote, exportJson } from "./operations-data";
import { caseLabel, buildShiftHandover, filterCases, median } from "@/lib/operations-view.mjs";

export type IncidentCase = {
  id: string;
  session_id: string | null;
  asset_id: string | null;
  asset_name?: string | null;
  asset_verified?: boolean;
  blocked_actions?: { name: string; reason: string | null; at: string }[];
  issue: string | null;
  reported_urgency: string | null;
  status: string;
  at: string | null;
  ticket_id?: string | null;
  reason?: string | null;
};
export type Operations = {
  summary: { sessions: number; confirmed_tickets: number; pending_drafts: number; blocked_sessions: number; unresolved_sessions: number };
  cases: IncidentCase[];
  latency: { at: string; session_id: string; stt_ms?: number | null; llm_ms?: number | null; tts_ms?: number | null; first_audio_ms?: number | null }[];
  handover: { generated_at: string; tickets: IncidentCase[]; pending: IncidentCase[]; blocked: IncidentCase[] };
  scope?: string;
};
const date = (value: string | null) => value ? new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Time unknown";
const milliseconds = (value: number | null) => value === null ? "—" : `${Math.round(value).toLocaleString()} ms`;

export function OperationsOverview({ onStartVoice, onOpenSession, onPermissions }: { onStartVoice: (assetId?: string) => void; onOpenSession: (id: string) => void; onPermissions: () => void }) {
  const { data, error, reload } = useRemote<Operations>("operations");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const chartId = useId().replaceAll(":", "");
  const cases = useMemo(() => filterCases(data?.cases ?? [], query, filter), [data, query, filter]);
  const measured = data?.latency.filter((row) => typeof row.first_audio_ms === "number" && Number.isFinite(row.first_audio_ms)) ?? [];
  const points = [...measured].sort((a, b) => a.at.localeCompare(b.at)).slice(-24);
  const max = Math.max(1, ...points.map((row) => row.first_audio_ms!));
  const coords = points.map((row, index) => ({ x: 12 + index / Math.max(1, points.length - 1) * 576, y: 100 - row.first_audio_ms! / max * 78, row }));
  const line = coords.map(({ x, y }) => `${x},${y}`).join(" ");
  const handover = data ? buildShiftHandover(data.handover) : "";
  const summary = data?.summary;
  const outcomes = ["ticket_created", "draft_pending", "blocked", "existing_ticket", "lookup_only", "failed", "reported", "unknown", "no_activity"].map((status) => ({ status, count: data?.cases.filter((row) => row.status === status).length ?? 0 })).filter((row) => row.count > 0);
  async function copyHandover() {
    try { await navigator.clipboard.writeText(handover); setNotice("Shift handover copied. Nothing was sent or dispatched."); }
    catch { setNotice("Clipboard unavailable. Use Export to save the handover locally."); }
  }
  if (!data && !error) return <div className="incident-overview overview-loading" role="status" aria-label="Loading operations"><div className="mascot-inline-notice"><FennMascot size={40} expression="loading"/> Loading operations…</div><div className="operations-intro skeleton" /><div className="incident-kpis">{Array.from({length:5},(_,index)=><div className="skeleton" key={index}/>)}</div><div className="incident-main-grid"><div className="skeleton"/><div className="skeleton"/></div></div>;
  if (!data) return <section className="incident-overview operations-unavailable"><FennMascot size={72} expression="offline"/><h2>Operations records unavailable</h2><p>{error || "Connect the local backend to load recorded incidents."}</p><Button variant="secondary" size="sm" icon={<RefreshCw size={13}/>} onClick={reload}>Retry records</Button></section>;
  return (
    <div className="incident-overview">
      <section className="operations-intro">
        <div><span className="ops-eyebrow"><span/> EVIDENCE-FIRST OPERATIONS</span><h2>Every report needs a clear next step.</h2><p>Review what the crew reported, what was verified, and what still needs a decision.</p></div>
        <Button size="sm" icon={<Mic size={14}/>} iconRight={<ArrowRight size={13}/>} onClick={()=>onStartVoice()}>Report an incident</Button>
      </section>
      {error && <div className="ops-stale" role="status"><FennMascot size={34} expression="update"/> Showing the last loaded records. {error}<button type="button" onClick={reload}>Retry</button></div>}
      <section className="incident-kpis" aria-label="Recorded operations totals">
        {[
          { label:"Sessions started", value:summary!.sessions, icon:Mic, note:"Includes empty connections" },
          { label:"Confirmed tickets", value:summary!.confirmed_tickets, icon:Ticket, note:"Created after confirmation" },
          { label:"Drafts awaiting review", value:summary!.pending_drafts, icon:ClipboardList, note:"Not confirmed tickets" },
          { label:"Blocked sessions", value:summary!.blocked_sessions, icon:ShieldAlert, note:"A tool was denied by policy" },
          { label:"Unresolved sessions", value:summary!.unresolved_sessions, icon:Wrench, note:"No confirmed ticket outcome" },
        ].map(({label,value,icon:Icon,note})=><article key={label}><span><Icon size={13}/>{label}</span><strong>{value.toLocaleString()}</strong><small>{note}</small></article>)}
      </section>
      <div className="ops-scope">{data.scope || "Derived from recorded local sessions, drafts and confirmed tickets."}<button type="button" onClick={reload} aria-label="Refresh operations records"><RefreshCw size={12}/>Refresh</button></div>
      <div className="incident-main-grid">
        <section className="incident-case-panel">
          <header><div><h3>Incident desk <span>{data.cases.length}</span></h3><p>Evidence by asset. A draft is not a created ticket.</p></div></header>
          <div className="incident-filters"><label><Search size={13}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find an asset, issue or ticket…" aria-label="Search recorded incidents"/>{query && <button type="button" onClick={()=>setQuery("")} aria-label="Clear incident search">×</button>}</label><Select aria-label="Filter incident evidence" value={filter} onValueChange={setFilter} options={[{value:"all",label:"All evidence"},{value:"attention",label:"Needs attention"},{value:"draft_pending",label:"Drafts to review"},{value:"blocked",label:"Policy blocked"},{value:"ticket_created",label:"Confirmed tickets"}]}/></div>
          <div className="incident-case-list">
            {cases.length ? cases.map(item=><article className="incident-case" key={item.id}><div className="case-asset"><Wrench size={15}/><div><strong>{item.asset_id || "Asset not verified"}</strong><span>{item.asset_name || (item.asset_verified ? "Verified identifier" : "Identifier not verified")}</span></div></div><div className="case-evidence"><h4>{item.issue || "No issue recorded"}</h4><div><span className={`case-status status-${item.status}`}>{caseLabel(item.status)}</span>{item.reported_urgency ? <span className={`case-urgency urgency-${item.reported_urgency}`}>{item.reported_urgency} urgency</span> : <span className="case-unknown">Urgency unknown</span>}{item.ticket_id && <code>{item.ticket_id}</code>}</div>{(item.reason || item.blocked_actions?.length) ? <p>{item.reason || Array.from(new Set(item.blocked_actions?.map(action => action.reason || action.name))).join("; ")}</p> : null}</div><div className="case-actions"><time>{date(item.at)}</time>{item.session_id ? <button type="button" onClick={()=>onOpenSession(item.session_id!)}>Review session <ArrowUpRight size={12}/></button> : <small>Session unavailable</small>}{item.asset_id && <button type="button" className="case-followup" onClick={()=>onStartVoice(item.asset_id!)}>Follow up <ArrowRight size={11}/></button>}</div></article>) : <div className="ops-empty"><FennMascot size={64} expression={query||filter!=="all"?"no-results":"success"}/><h4>{query || filter !== "all" ? "No matching evidence" : "The desk is clear of recorded cases"}</h4><p>{query || filter !== "all" ? "Try another asset or clear the filter." : "Start a report to collect the asset, issue and explicit urgency. Nothing is created until you confirm."}</p>{!query && filter === "all" && <button type="button" onClick={()=>onStartVoice()}>Start a report <ArrowRight size={12}/></button>}</div>}
          </div>
        </section>
        <aside className="shift-handover">
          <header><span className="handover-icon"><ClipboardList size={17}/></span><div><h3>Shift handover</h3><p>Local digest, grounded in the record.</p></div></header>
          <div className="handover-groups">{[{label:"Confirmed",rows:data.handover.tickets,kind:"confirmed"},{label:"Awaiting a decision",rows:data.handover.pending,kind:"pending"},{label:"Policy blocked",rows:data.handover.blocked,kind:"blocked"}].map(({label,rows,kind})=><section key={kind}><div><i className={`handover-dot ${kind}`}/><h4>{label}</h4><span>{rows.length}</span></div>{rows.length ? rows.slice(0,3).map(item=><button key={item.id} type="button" disabled={!item.session_id} onClick={()=>item.session_id && onOpenSession(item.session_id)}><strong>{item.asset_id || "Unverified asset"}</strong><span>{item.issue || "No issue recorded"}</span><ArrowUpRight size={11}/></button>) : <p>No recorded items in this group.</p>}{rows.length > 3 && <small>+{rows.length-3} more in the exported digest</small>}</section>)}</div>
          {data.handover.blocked.length > 0 && <button className="handover-policy" type="button" onClick={onPermissions}><ShieldAlert size={13}/>Review tool permissions <ArrowRight size={12}/></button>}
          <div className="handover-actions"><Button variant="secondary" size="sm" icon={<Copy size={12}/>} onClick={()=>void copyHandover()}>Copy handover</Button><Button variant="ghost" size="sm" icon={<Download size={12}/>} onClick={()=>exportJson({ ...data.handover, text:handover },"fennvox-shift-handover.json")}>Export</Button></div><p className="handover-notice" role="status">{notice || "Nothing is dispatched automatically. Review and share this digest yourself."}</p><time>Generated {date(data.handover.generated_at)}</time>
        </aside>
      </div>
      <div className="ops-evidence-grid">
        <section className="ops-latency"><header><div><h3><Gauge size={14}/>Response timing</h3><p>Session-average first audio, not an acoustic benchmark.</p></div><strong>{milliseconds(median(measured.map(row=>row.first_audio_ms!)))}<small>median session average</small></strong></header>{points.length ? <div className="ops-trend"><svg viewBox="0 0 600 112" role="img" aria-label={`First-audio timing for ${points.length} measured sessions`} preserveAspectRatio="none"><defs><linearGradient id={chartId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d6a16a" stopOpacity=".17"/><stop offset="1" stopColor="#d6a16a" stopOpacity="0"/></linearGradient></defs>{coords.length>1 && <><polygon points={`12,112 ${line} ${coords.at(-1)!.x},112`} fill={`url(#${chartId})`}/><polyline points={line} fill="none" stroke="#c9a077" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/></>}{coords.map(({x,y,row},index)=><circle key={`${row.at}-${index}`} cx={x} cy={y} r="2.4" fill="#d7b38b"><title>{date(row.at)}: {milliseconds(row.first_audio_ms!)}</title></circle>)}</svg><div><span>{date(points[0].at)}</span><span>{points.length} measured sessions</span><span>{date(points.at(-1)!.at)}</span></div></div> : <div className="ops-no-timing"><FennMascot size={43} expression="ready"/> No completed first-audio observations yet. Text turns do not create microphone latency samples. Stage values below are medians of recorded session averages.</div>}<div className="ops-stage-times">{[{key:"stt_ms",label:"Speech to text"},{key:"llm_ms",label:"Tool decision"},{key:"tts_ms",label:"Speech synthesis"}].map(({key,label})=><div key={key}><span>{label}</span><strong>{milliseconds(median(data.latency.map(row=>row[key as "stt_ms"] ?? null)))}</strong></div>)}</div></section>
        <section className="ops-outcomes"><header><h3><Check size={14}/>Case evidence</h3><p>Observed outcomes, without inferred open or closed states.</p></header>{data.cases.length ? <><div className="ops-outcome-bar" aria-hidden="true">{outcomes.map(row=><span key={row.status} className={`status-fill-${row.status}`} style={{flex:row.count}}/>)}</div><div className="ops-outcome-rows">{outcomes.map(row=><div key={row.status}><span><i className={`status-fill-${row.status}`}/>{caseLabel(row.status)}</span><strong>{row.count}</strong></div>)}</div></> : <p className="ops-no-timing">Outcome distribution appears after a recorded session.</p>}</section>
      </div>
    </div>
  );
}
