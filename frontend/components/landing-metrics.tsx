import Link from "next/link";
import { ArrowUpRight, AudioLines, Database, History, LockKeyhole, ShieldCheck, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { MascotPeek } from "./ui/fenn-mascot";
import { EditorialBackdrop } from "./editorial-art";
import { LANDING_SAMPLE_ANALYTICS as analytics, LANDING_SAMPLE_USAGE as usage, LANDING_SAMPLE_SESSIONS as sessions, LANDING_SAMPLE_PERMISSIONS as permissions } from "@/lib/landing-sample-data";

const format = (value: number) => value.toLocaleString("en-US");
const compact = (value: number) => value >= 1e6 ? (value / 1e6).toFixed(1) + "M" : value >= 1000 ? Math.round(value / 1000) + "k" : format(value);
const names = ["lookup_equipment", "list_existing_tickets", "draft_ticket", "create_ticket"];
const toolLabels = ["Equipment lookup", "Existing tickets", "Draft ticket", "Create ticket"];
const toolColors = ["#4b99cf", "#9672cb", "#d4a25c", "#589678"];
const toolTotals = names.map(name => analytics.tool_activity.filter(row => row.name === name).reduce((sum,row)=>sum+row.count,0));
const calls = toolTotals.reduce((sum,count)=>sum+count,0);
const firstAudio = analytics.turns.flatMap(turn => typeof turn.first_audio_ms === "number" ? [turn.first_audio_ms]:[]).sort((a,b)=>a-b);
const mid = Math.floor(firstAudio.length/2);
const median = firstAudio.length % 2 ? firstAudio[mid] : (firstAudio[mid-1]+firstAudio[mid])/2;
const dayTotals = analytics.daily_sessions.map(row=>row.count);
const maxDay = Math.max(...dayTotals, 1);
const totalTokens = usage.totals.input_tokens + usage.totals.output_tokens;
let accumulated = 0;
const cumulative = usage.daily.map(day=>(accumulated+=day.input_tokens+day.output_tokens));
const maxTokens = Math.max(...cumulative,1);
const points = cumulative.map((value,index)=>`${18+index/(Math.max(1,cumulative.length-1))*324},${142-value/maxTokens*126}`);
const line = "M"+points.join(" L");
const area = line+" L342,142 L18,142 Z";

function Panel({kind, title, description, href, children, label, icon, peek=false}:{
  kind:string; title:string; description:string; href:string; label:string; icon:ReactNode; children:ReactNode; peek?:boolean;
}) {
  return <article className={`metric-story-panel metric-story-${kind}`} data-reveal>
    {peek && <span className="metric-story-perch"><MascotPeek expression="success" delay={0.6}/></span>}
    <div className="metric-story-visual">
      <div className="metric-story-window">
        <header className="metric-window-top">
          <span>{icon}{label}</span><small>Example</small>
        </header>
        {children}
      </div>
    </div>
    <footer className="metric-story-caption">
      <h3><Link href={href}>{title}<ArrowUpRight size={15}/></Link></h3>
      <p>{description}</p>
    </footer>
  </article>;
}

/** Curated product previews use the same illustrative records as the workspace sample.
 * All values are derived from fixtures, never represented as live usage. */
export function LandingMetrics() {
  return <section id="metrics" className="product-container metrics-gallery metrics-editorial" aria-labelledby="metrics-gallery-title">
    <header className="metric-editorial-intro" data-reveal>
      <div><span className="use-case-kicker">EVERY TURN, ACCOUNTED FOR</span><h2 id="metrics-gallery-title">Know what happened.<br/>Know what it used.</h2></div>
      <div className="metric-editorial-intro-side"><p>Inspect conversation quality, reported usage and every confirmed action. See your own recorded data in the workspace.</p>
      <Link href="/playground?view=analytics" className="landing-ink-button outlined">Explore analytics <ArrowUpRight size={14}/></Link></div>
    </header>
    <p className="metric-example-label"><span/> Illustrative workspace · sample data, not measured performance</p>
    <div className="metric-story-grid editorial-stage editorial-stage-metrics"><EditorialBackdrop scene="metrics"/>
      <Panel kind="quality" title="Conversation analytics" description="See how many conversations happened, their response timing and interruptions." href="/playground?view=analytics" label="Conversation analytics" icon={<AudioLines size={15}/>}>
        <div className="metric-quality-content">
          <div className="metric-quality-statline">
            <div><small>Conversations</small><strong>{format(analytics.conversations)}</strong></div>
            <div><small>First audio · median</small><strong>{(median/1000).toFixed(2)} <em>s</em></strong></div>
            <div><small>Interruptions</small><strong>{format(analytics.interruptions)}</strong></div>
          </div>
          <div className="metric-chart-title"><span>Daily conversations</span><small>Last 14 days</small></div>
          <div className="metric-bars" role="img" aria-label={`Illustrative daily conversation counts: ${dayTotals.join(", ")}`}>
            {dayTotals.map((count,index)=><div className="metric-bar-item" key={index}><span>{count}</span><i style={{height:`${count/maxDay*100}%`}}/></div>)}
          </div>
          <div className="metric-chart-axis"><span>{analytics.activity_days[0].slice(5).replace("-","/")}</span><span>{analytics.activity_days.at(-1)?.slice(5).replace("-","/")}</span></div>
        </div>
      </Panel>
      <Panel kind="usage" title="Usage & metrics" description="Track reported tokens and audio units by provider, model and input channel." href="/playground?view=usage" label="Reported model usage" icon={<Database size={15}/>}>
        <div className="metric-usage-content">
          <div className="metric-usage-total"><strong>{compact(totalTokens)}</strong><span>tokens</span><small>{format(usage.totals.turns)} turns</small></div>
          <div className="metric-usage-chart">
            <svg viewBox="0 0 360 153" role="img" aria-label={`Cumulative reported token usage: ${format(totalTokens)} tokens in sample period`}>
              <defs><linearGradient id="fennvox-metric-area" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#4b99cf" stopOpacity=".2"/><stop offset="1" stopColor="#4b99cf" stopOpacity=".025"/></linearGradient></defs>
              {[16,79,142].map(y=><line key={y} x1="18" x2="342" y1={y} y2={y} stroke="#dededb" strokeDasharray="3 5"/>)}
              <path d={area} fill="url(#fennvox-metric-area)"/>
              <path d={line} stroke="#398bcc" strokeWidth="2.5" fill="none" strokeLinejoin="round" strokeLinecap="round"/>
              <circle cx="342" cy={142-cumulative.at(-1)!/maxTokens*126} r="3.5" fill="#398bcc"/>
            </svg>
            <div className="metric-chart-axis"><span>{usage.days[0].slice(5).replace("-","/")}</span><span>Cumulative tokens</span><span>{usage.days.at(-1)?.slice(5).replace("-","/")}</span></div>
          </div>
          <div className="metric-usage-breakdown"><span><i/>{compact(usage.totals.input_tokens)} input</span><span><i/>{compact(usage.totals.output_tokens)} output</span><span>{usage.totals.unreported_turns} partial reports</span></div>
        </div>
      </Panel>
      <Panel kind="history" title="Session history" description="Inspect the transcript, evidence and action outcome together." href="/playground?view=history" label="Recent conversations" icon={<History size={15}/>} peek>
        <div className="metric-history-content">
          {sessions.slice(0,3).map((item)=><div className="metric-history-row" key={item.id}><span className="metric-row-icon"><History size={14}/></span><span><strong>{item.provider}</strong><small>{item.model}</small></span><small className="metric-history-time">{item.started.slice(11,16)}</small></div>)}
        </div>
      </Panel>
      <Panel kind="tools" title="Tool activity" description="Review the lookups, ticket drafts and confirmed writes." href="/playground?view=analytics" label="Tool activity" icon={<Wrench size={15}/>}>
        <div className="metric-tools-content">
          <div className="metric-tools-total"><strong>{format(calls)}</strong><span>recorded calls</span></div>
          {toolTotals.map((count,index)=><div className="metric-tool-row" key={names[index]}><span>{toolLabels[index]} <b>{format(count)}</b></span><div><i style={{width:`${count/Math.max(...toolTotals)*100}%`,backgroundColor:toolColors[index]}}/></div></div>)}
        </div>
      </Panel>
      <Panel kind="policy" title="Permissions" description="Keep consequential actions under explicit human control." href="/playground?view=permissions" label="Action policy" icon={<ShieldCheck size={15}/>}>
        <div className="metric-policy-content">
          {permissions.rules.map(item=><div className="metric-policy-row" key={item.name}><span>{item.confirmation?<LockKeyhole size={13}/>:<ShieldCheck size={13}/>} {item.label}</span><small data-confirmation={item.confirmation}>{!item.enabled?"Blocked":item.confirmation?"Ask first":"Enabled"}</small></div>)}
        </div>
      </Panel>
    </div>
  </section>;
}
