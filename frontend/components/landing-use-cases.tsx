import { Check, ClipboardList, LockKeyhole, Mic, Phone, ShieldCheck } from "lucide-react";
import { CableFox, EditorialBackdrop } from "./editorial-art";

const roles = [
  {kind:"maintenance",number:"Worker",title:"Press one button and talk.",description:"Open your company link on any phone. Start the call, say what is wrong, end the call.",icon:Phone},
  {kind:"reception",number:"Everyone",title:"See what is broken and what is fixed.",description:"One board for the whole company. No login, so it can stay open on a wall screen.",icon:ClipboardList},
  {kind:"support",number:"Admin",title:"Fix it, then close it.",description:"Sign in to call the worker back, mark tickets done and keep the machine list up to date.",icon:LockKeyhole},
] as const;

function RolePreview({kind}: {kind:typeof roles[number]["kind"]}) {
  return <div className={`role-panel-visual role-panel-${kind}`} aria-label="Example">
    <div className="role-preview-window">
      <div className="role-preview-top"><strong>{kind==="maintenance"?"Call":kind==="reception"?"Ticket board":"Admin"}</strong><small>Example</small></div>
      <div className="role-preview-body">
        {kind==="maintenance"?<>
          <div className="role-message spoken"><Mic size={13}/><span lang="hi-Latn">CV-04 se grinding noise aa rahi hai. Urgency high hai.</span></div>
          <div className="role-tool-result"><span>CV-04 · Conveyor 04</span><small><Check size={12}/> Found</small></div>
          <div className="role-approval-strip"><ShieldCheck size={13}/> Ticket ready <span>Say yes to send</span></div>
        </>:kind==="reception"?<>
          <div className="role-tool-result"><span>Conveyor 04</span><small>To fix</small></div>
          <div className="role-tool-result"><span>Forklift 12</span><small><Check size={12}/> Done</small></div>
        </>:<>
          <div className="role-tool-result"><span>Conveyor 04</span><small>To fix</small></div>
          <div className="role-approval-strip"><Check size={13}/> Belt changed <span>Mark done</span></div>
        </>}
      </div>
    </div>
  </div>;
}

export function LandingUseCases(){
  return <section id="use-cases" className="product-container landing-use-cases use-case-editorial" aria-labelledby="use-cases-heading">
    <header className="gallery-intro" data-reveal>
      <div><h2 id="use-cases-heading">Three people.<br/>Three simple pages.</h2></div>
      <div className="use-case-intro-right"><p>Every company gets its own call link and its own board. Everyone who works there uses the same two links.</p></div>
    </header>
    <div className="role-editorial-grid editorial-stage editorial-stage-use-cases">
      <EditorialBackdrop scene="use-cases"/>
      {roles.map(({kind,number,title,description,icon:Icon})=><article key={kind} className={`role-editorial-card role-editorial-${kind}`} data-reveal>
        <RolePreview kind={kind}/>
        <div className="role-editorial-caption"><span className="landing-role-index"><Icon size={13}/> {number}</span><h3>{title}</h3><p>{description}</p></div>
      </article>)}
      <CableFox/>
    </div>
  </section>;
}
