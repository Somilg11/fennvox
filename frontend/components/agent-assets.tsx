"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Bot, Building2, Edit3, Headphones, Plus, ShieldCheck, Sparkles, Wrench, Search, Trash2, X, ArrowLeft } from "lucide-react";
import { API, api } from "@/lib/use-voice";
import { Button } from "./ui/affect-button";
import { Badge } from "./ui/badge";
import { FennMascot } from "./ui/fenn-mascot";

export type AgentCategory = "factory" | "receptionist" | "consultant" | "support" | "custom";
export type AgentProfile = {
  name: string; category: AgentCategory; role: string; purpose: string; greeting: string;
  knowledge: string[]; boundaries: string[];
};
export type AgentAsset = AgentProfile & { id: string; builtin: boolean; mode: "maintenance" | "conversation"; updated_at: string | null };
export type AgentCatalog = { assets: AgentAsset[]; builder_ready: boolean };
const categories = [
  {value:"factory",label:"Factory & operations"}, {value:"receptionist",label:"Receptionist"},
  {value:"consultant",label:"Consultant"}, {value:"support",label:"Customer support"}, {value:"custom",label:"Custom"},
];
const icons = {factory:Wrench,receptionist:Building2,consultant:BookOpen,support:Headphones,custom:Bot};
const blank:AgentProfile={name:"",category:"custom",role:"",purpose:"",greeting:"",knowledge:[],boundaries:[]};
const starters=[
  {name:"Factory helpdesk",text:"Create a factory-specific query resolver. It should explain documented SOPs, shift information and equipment guidance from facts I provide. Ask what knowledge to add and never invent safety procedures."},
  {name:"Receptionist",text:"Create a friendly receptionist for my office. It answers visitor questions about opening hours, locations and services using details I provide. It must not claim to book a meeting or contact anyone."},
  {name:"Consultant",text:"Create a helpful software consultancy assistant. It explains our services, asks about the client's goals and clarifies missing requirements. Use only confirmed business details and never invent pricing."},
];
function profileOnly(asset:AgentAsset):AgentProfile {
  return {name:asset.name,category:asset.category,role:asset.role,purpose:asset.purpose,greeting:asset.greeting,knowledge:asset.knowledge,boundaries:asset.boundaries};
}
async function mutate<T>(path:string,body:unknown,method="POST"):Promise<T> {
  await api<AgentCatalog>("agent-assets");
  const response=await fetch(`${API}/api/${path}`,{
    method, credentials:"include", headers:{"Content-Type":"application/json"},
    body:method==="DELETE"?undefined:JSON.stringify(body), signal:AbortSignal.timeout(40000)
  });
  const data=await response.json();
  if(!response.ok) throw new Error(typeof data.detail==="string"?data.detail:"Invalid or incomplete asset profile. Check the fields and try again.");
  return data as T;
}
function ProfileForm({draft,onChange}:{draft:AgentProfile;onChange:(next:AgentProfile)=>void}){
  const set=<K extends keyof AgentProfile>(key:K,value:AgentProfile[K])=>onChange({...draft,[key]:value});
  return <div className="agent-profile-form">
    <div className="agent-form-row"><label>Asset name<input maxLength={80} value={draft.name} onChange={e=>set("name",e.target.value)} placeholder="e.g. Acme receptionist"/></label><label>Category<select aria-label="Agent category" value={draft.category} onChange={event=>set("category",event.target.value as AgentCategory)}>{categories.map(category=><option key={category.value} value={category.value}>{category.label}</option>)}</select></label></div>
    <label>Role<input maxLength={220} value={draft.role} onChange={e=>set("role",e.target.value)} placeholder="Who is this assistant?"/></label>
    <label>Purpose<textarea maxLength={600} rows={3} value={draft.purpose} onChange={e=>set("purpose",e.target.value)} placeholder="What questions should it help with?"/></label>
    <label>Opening greeting<input maxLength={300} value={draft.greeting} onChange={e=>set("greeting",e.target.value)} placeholder="How should it introduce itself?"/></label>
    <label>Verified knowledge <small>One fact per line. Only include details you know are accurate.</small><textarea rows={5} value={draft.knowledge.join("\n")} onChange={e=>set("knowledge",e.target.value.split("\n"))} placeholder="Opening hours…\nLocation…\nSupported services…"/></label>
    <label>Boundaries <small>One rule per line. Specify what the assistant must not claim or do.</small><textarea rows={3} value={draft.boundaries.join("\n")} onChange={e=>set("boundaries",e.target.value.split("\n"))} placeholder="Do not invent pricing.\nDo not promise bookings." /></label>
  </div>;
}
function AssetSheet({title,subtitle,onClose,busy,children}:{title:string;subtitle:string;onClose:()=>void;busy:boolean;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close()},[]);
  return <dialog ref={ref} className="asset-sheet" aria-labelledby="asset-sheet-title" onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
    <div className="asset-sheet-inner">
      <header className="asset-sheet-header"><div><h2 id="asset-sheet-title">{title}</h2><p>{subtitle}</p></div><button type="button" className="asset-sheet-close" aria-label="Close asset sheet" disabled={busy} onClick={onClose}><X size={19}/></button></header>
      {children}
    </div>
  </dialog>
}
export function AgentAssets({onUse,onChanged,activeSessionAssetId}:{onUse:(id:string)=>void;onChanged:(deletedId?:string)=>void;activeSessionAssetId:string|null}){
  const [catalog,setCatalog]=useState<AgentCatalog|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [notice,setNotice]=useState("");
  const [open,setOpen]=useState(false);
  const [step,setStep]=useState<"describe"|"review">("describe");
  const [editId,setEditId]=useState<string|null>(null);
  const [draft,setDraft]=useState<AgentProfile|null>(null);
  const [descriptions,setDescriptions]=useState<string[]>([]);
  const [questions,setQuestions]=useState<string[]>([]);
  const [questionHistory,setQuestionHistory]=useState<string[][]>([]);
  const [text,setText]=useState("");
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState<"generate"|"save"|"delete"|null>(null);
  const [deleting,setDeleting]=useState<AgentAsset|null>(null);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{let active=true;api<AgentCatalog>("agent-assets").then(data=>{if(active){setCatalog(data);setError(null)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[revision]);
  const filtered=catalog?.assets.filter(asset=>[asset.name,asset.category,asset.purpose].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())))||[];
  function begin(seed=""){setOpen(true);setStep("describe");setEditId(null);setDraft(null);setDescriptions([]);setQuestions([]);setQuestionHistory([]);setText(seed);setError(null);setNotice("");}
  function edit(asset:AgentAsset){setOpen(true);setStep("review");setEditId(asset.id);setDraft(profileOnly(asset));setDescriptions([]);setQuestions([]);setQuestionHistory([]);setText("");setError(null);setNotice("");}
  function close(){if(!busy){setOpen(false);setError(null);setNotice("");}}
  async function generate(){
    const value=text.trim();if(!value||descriptions.length>=6||busy)return;
    const next=[...descriptions,value];setBusy("generate");setError(null);
    try{
      const result=await mutate<{profile:AgentProfile;questions:string[]}>("agent-assets/generate",{descriptions:next,questions_history:questionHistory,base_profile:editId?draft:null});
      setDescriptions(next);setQuestions(result.questions);setQuestionHistory(previous=>[...previous,result.questions].slice(-5));setDraft(result.profile);setText("");
      if(!result.questions.length)setStep("review");
      setNotice("Draft ready. Review every fact before saving.");
    }catch(e){setError(e instanceof Error?e.message:"Generation failed")}finally{setBusy(null)}
  }
  async function save(){
    if(!draft||busy)return;
    setBusy("save");setError(null);
    const normalized={...draft,knowledge:draft.knowledge.map(v=>v.trim()).filter(Boolean),boundaries:draft.boundaries.map(v=>v.trim()).filter(Boolean)};
    try{
      const saved=await mutate<AgentAsset>(editId?`agent-assets/${editId}`:"agent-assets",normalized,editId?"PATCH":"POST");
      setNotice(`${saved.name} saved. Select it in Playground.`);setOpen(false);setDraft(null);setRevision(v=>v+1);onChanged();
    }catch(e){setError(e instanceof Error?e.message:"Save failed")}finally{setBusy(null)}
  }
  async function remove(){
    if(!deleting||busy||deleting.builtin||deleting.id===activeSessionAssetId)return;
    setBusy("delete");setError(null);
    try{
      await mutate<{deleted:string}>(`agent-assets/${deleting.id}`,undefined,"DELETE");
      setCatalog(previous=>previous?{...previous,assets:previous.assets.filter(asset=>asset.id!==deleting.id)}:previous);
      setNotice(`${deleting.name} deleted. Saved session history has been retained.`);
      onChanged(deleting.id);setDeleting(null);setRevision(v=>v+1);
    }catch(e){setError(e instanceof Error?e.message:"Deletion failed")}finally{setBusy(null)}
  }
  const savedCount=catalog?.assets.filter(asset=>!asset.builtin).length||0;
  return <div className="agent-assets-view">
    <section className="agent-assets-intro">
      <div className="asset-hero-copy"><span className="asset-hero-icon"><Bot size={24}/></span><div><h2>Your agents, your context</h2><p>Build reusable voice assistants with Groq and test them with Sarvam. Every profile is reviewed by you.</p></div></div>
      <Button icon={<Plus size={15}/>} size="sm" onClick={()=>begin()}>Create asset</Button>
    </section>
    {!open&&!deleting&&notice&&<div className="agent-notice mascot-inline-notice" role="status"><FennMascot size={36} expression="saved"/>{notice}</div>}
    {!open&&!deleting&&error&&<div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={34} expression="alert"/>{error}<Button size="sm" variant="ghost" onClick={()=>setRevision(v=>v+1)}>Retry</Button></div>}
    <section className="agent-catalog">
      <div className="agent-library-toolbar"><div><h3>Agent library</h3><p>{catalog?`${catalog.assets.length} ${catalog.assets.length===1?"agent":"agents"} · ${savedCount} custom`:"Loading agents…"}</p></div><label className="agent-search"><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search agents…" aria-label="Search agents"/></label></div>
      <div className="agent-card-grid">
        {!catalog&&!error&&<div className="agent-filter-empty" role="status"><FennMascot size={58} expression="loading"/><strong>Loading your agents…</strong></div>}
        {catalog&&filtered.map(asset=>{
          const Icon=icons[asset.category]||Bot;
          return <article className="agent-asset-card" key={asset.id}>
            <div className="agent-card-top"><span className={`agent-card-icon category-${asset.category}`}><Icon size={20}/></span><Badge tone={asset.builtin?"success":"neutral"}>{asset.builtin?"Built in":"Custom"}</Badge></div>
            <h3>{asset.name}</h3><p>{asset.purpose}</p>
            <div className="agent-card-meta"><span><ShieldCheck size={12}/>{asset.mode==="maintenance"?"Ticket workflow":"Context Q&A"}</span><span><BookOpen size={12}/>{asset.knowledge.length} {asset.knowledge.length===1?"fact":"facts"}</span></div>
            <div className="agent-card-actions"><Button size="sm" disabled={!!activeSessionAssetId} iconRight={<ArrowRight size={13}/>} onClick={()=>onUse(asset.id)}>Open playground</Button>
              {!asset.builtin&&<div className="asset-card-secondary"><Button size="sm" variant="ghost" icon={<Edit3 size={14}/>} aria-label={`Edit ${asset.name}`} onClick={()=>edit(asset)}>Edit</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14}/>} aria-label={`Delete ${asset.name}`} disabled={activeSessionAssetId===asset.id} onClick={()=>{setError(null);setNotice("");setDeleting(asset)}}/></div>}
            </div>
          </article>
        })}
        {catalog&&!filtered.length&&query.trim()&&<div className="agent-filter-empty"><FennMascot size={60} expression="no-results"/><strong>No matching agents</strong><p>Try another name or category.</p><Button size="sm" variant="ghost" onClick={()=>setQuery("")}>Clear search</Button></div>}
        {catalog&&!query.trim()&&<button className="agent-new-card" onClick={()=>begin()}><FennMascot size={64} expression="welcome"/><strong>Create an agent asset</strong><span>Describe a role or start with a template.</span></button>}
      </div>
    </section>
    <section className="agent-catalog"><div className="agent-section-title"><h3>Start with a template</h3><span>Editable starter ideas</span></div><div className="agent-starter-grid">{starters.map((item,i)=>{const Icon=[Wrench,Building2,BookOpen][i];return <button key={item.name} onClick={()=>begin(item.text)}><span className="starter-icon"><Icon size={18}/></span><div><strong>{item.name}</strong><small>{["Operations and SOPs","Visitor information","Services and requirements"][i]}</small></div><ArrowRight size={15}/></button>})}</div></section>
    <div className="agent-asset-footer"><ShieldCheck size={14}/> Custom agents use reviewed knowledge only. The warehouse agent alone can create confirmed local tickets.</div>
    {open&&<AssetSheet title={editId?"Edit agent asset":"Create agent asset"} subtitle={editId?"Update the context used by future sessions.":"Describe a role, then review its generated context."} busy={!!busy} onClose={close}>
      <div className="asset-sheet-steps" aria-label="Asset builder steps"><button type="button" data-active={step==="describe"} onClick={()=>setStep("describe")} disabled={!!busy}><span>1</span> Describe</button><ChevronStep/><button type="button" data-active={step==="review"} onClick={()=>setStep("review")} disabled={!draft||!!busy}><span>2</span> Review & save</button></div>
      <div className="asset-sheet-body">
        {error&&<div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={34} expression="alert"/>{error}</div>}
        {notice&&<div className="agent-notice mascot-inline-notice" role="status"><FennMascot size={32} expression="success"/>{notice}</div>}
        {step==="describe"?<>
          <div className="sheet-section-heading"><h3>What should this agent do?</h3><Badge tone={catalog?.builder_ready?"success":"warning"}>{catalog?.builder_ready?"Groq ready":"Groq key required"}</Badge></div>
          <div className="agent-builder-conversation" role="log" aria-label="Asset authoring conversation">
            {!descriptions.length&&!questions.length&&<div className="agent-builder-empty"><FennMascot size={65} expression={busy==="generate"?"working":"ready"}/><strong>{busy==="generate"?"Building your agent…":"Start with a rough idea."}</strong><p>{busy==="generate"?"Groq is preparing your reviewed context.":"Describe the job, tone, facts and boundaries. Groq will ask questions to fill the gaps."}</p></div>}
            {descriptions.map((description,i)=><div key={i} className="agent-builder-message"><small>You</small><p>{description}</p></div>)}
            {busy==="generate"&&descriptions.length>0&&<div className="mascot-inline-notice agent-notice" role="status"><FennMascot size={40} expression="working"/> Refining your agent…</div>}
            {questions.length>0&&<div className="agent-builder-questions"><strong>Clarify these details</strong>{questions.map((question,i)=><p key={i}>{i+1}. {question}</p>)}</div>}
          </div>
          <label className="agent-builder-input">{descriptions.length?"Add details or answer the questions":"Describe your assistant"}<textarea maxLength={2500} rows={6} value={text} onChange={e=>setText(e.target.value)} placeholder="I need an assistant that…" /></label>
          <p className="agent-privacy">Descriptions are sent to Groq. Do not include credentials or confidential data. {descriptions.length}/6 refinement turns.</p>
          <div className="agent-builder-actions"><Button icon={<Sparkles size={14}/>} size="sm" loading={busy==="generate"} disabled={!text.trim()||!catalog?.builder_ready||descriptions.length>=6||!!busy} onClick={()=>void generate()}>{descriptions.length?"Refine draft":"Generate draft"}</Button><Button size="sm" variant="ghost" disabled={!!busy} onClick={()=>{if(!draft)setDraft({...blank});setStep("review");setNotice("");}}>Edit manually</Button></div>
        </>:draft?<><div className="sheet-section-heading"><h3>Agent profile</h3><Badge>{editId?"EDITING":"REVIEW DRAFT"}</Badge></div><ProfileForm draft={draft} onChange={setDraft}/></>:null}
      </div>
      <footer className="asset-sheet-footer">{step==="describe"?<><Button variant="ghost" size="sm" disabled={!!busy} onClick={close}>Cancel</Button><Button size="sm" disabled={!draft||!!busy} iconRight={<ArrowRight size={14}/>} onClick={()=>setStep("review")}>Review draft</Button></>:<><Button variant="ghost" size="sm" icon={<ArrowLeft size={14}/>} disabled={!!busy} onClick={()=>setStep("describe")}>Refine with Groq</Button><Button size="sm" loading={busy==="save"} disabled={!!busy||!draft||!draft.name.trim()||!draft.role.trim()||draft.purpose.trim().length<5||!draft.greeting.trim()} icon={<ShieldCheck size={14}/>} onClick={()=>void save()}>{editId?"Save changes":"Save asset"}</Button></>}</footer>
    </AssetSheet>}
    {deleting&&<AssetSheet title="Delete agent asset?" subtitle="This removes the saved context from your library." busy={!!busy} onClose={()=>{setDeleting(null);setError(null)}}>
      <div className="asset-sheet-body"><div className="delete-asset-warning"><FennMascot size={50} expression="alert"/><div><strong>{deleting.name}</strong><p>Future sessions cannot select this agent. Existing session history and transcripts will remain. This cannot be undone.</p></div></div>{error&&<div className="agent-error mascot-inline-notice" role="alert"><FennMascot size={34} expression="alert"/>{error}</div>}</div>
      <footer className="asset-sheet-footer"><Button size="sm" variant="ghost" disabled={!!busy} onClick={()=>{setDeleting(null);setError(null)}}>Cancel</Button><Button size="sm" variant="destructive" icon={<Trash2 size={14}/>} loading={busy==="delete"} disabled={!!busy||activeSessionAssetId===deleting.id} onClick={()=>void remove()}>Delete asset</Button></footer>
    </AssetSheet>}
  </div>
}
function ChevronStep(){return <ArrowRight size={14} aria-hidden="true"/>}
