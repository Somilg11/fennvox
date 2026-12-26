import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Headphones, LockKeyhole, Mic, Radio, Search, ShieldCheck, Wrench } from "lucide-react";
import { CableFox, EditorialBackdrop } from "./editorial-art";

const roles = [
  {kind:"maintenance",number:"01 · Maintenance",title:"From spoken incident to verified action.",description:"Identify equipment, check existing tickets, and create a ticket only after you approve the draft.",href:"/playground?view=playground",link:"Try the warehouse agent",icon:Wrench},
  {kind:"reception",number:"02 · Reception",title:"A welcoming voice that knows your business.",description:"Answer questions about hours, services and directions from a reviewed knowledge profile.",href:"/playground?view=assets",link:"Create a receptionist",icon:Headphones},
  {kind:"support",number:"03 · Support",title:"Make specialist knowledge easier to ask for.",description:"Build a factory helpdesk or consultant that answers from your context and stays within its boundaries.",href:"/playground?view=assets",link:"Build an agent asset",icon:Search},
] as const;

function AgentPreview({kind}: {kind:typeof roles[number]["kind"]}) {
  return <div className={`role-panel-visual role-panel-${kind}`} aria-label="Illustrative example conversation">
    <div className="role-preview-window">
      <div className="role-preview-top"><Image src="/brand/fennvox-mark.png" alt="" width={21} height={21} unoptimized/><strong>{kind==="maintenance"?"Warehouse agent":kind==="reception"?"Reception agent":"Support agent"}</strong><small>Example</small></div>
      <div className="role-preview-body">
        <div className="role-message spoken"><Mic size={13}/><span>{kind==="maintenance"?"Conveyor CV-04 is making a grinding noise.":kind==="reception"?"When does the office close today?":"Where is the shutdown procedure?"}</span></div>
        {kind==="maintenance"?<>
          <div className="role-tool-result"><span><Search size={13}/> CV-04 · Conveyor</span><small><Check size={12}/> Equipment verified</small></div>
          <div className="role-approval-strip"><LockKeyhole size={13}/> Ticket draft <span>Confirm first</span></div>
        </>:kind==="reception"?<>
          <div className="role-message answer"><Radio size={13}/><span>We close at 6 PM today.</span></div>
          <div className="role-context-tag"><Check size={12}/> Reviewed office hours</div>
        </>:<>
          <div className="role-message answer"><Radio size={13}/><span>Check the reviewed equipment guide.</span></div>
          <div className="role-context-tag"><ShieldCheck size={12}/> Context only</div>
        </>}
      </div>
    </div>
  </div>;
}

export function LandingUseCases(){
  return <section id="use-cases" className="product-container landing-use-cases use-case-editorial" aria-labelledby="use-cases-heading">
    <header className="gallery-intro" data-reveal>
      <div><span className="use-case-kicker">One engine, many contexts</span><h2 id="use-cases-heading">Make a voice agent<br/>for the way you work.</h2></div>
      <div className="use-case-intro-right"><p>Describe a role, review its knowledge and boundaries, then speak with it in the playground. Start with a template or build your own.</p><Link href="/playground?view=assets" className="landing-ink-button outlined">Explore agent assets <ArrowRight size={14}/></Link></div>
    </header>
    <div className="role-editorial-grid editorial-stage editorial-stage-use-cases">
      <EditorialBackdrop scene="use-cases"/>
      {roles.map(({kind,number,title,description,href,link,icon:Icon})=><article key={kind} className={`role-editorial-card role-editorial-${kind}`} data-reveal>
        <AgentPreview kind={kind}/>
        <div className="role-editorial-caption"><span className="landing-role-index"><Icon size={13}/> {number}</span><h3>{title}</h3><p>{description}</p><Link href={href}>{link}<ArrowRight size={13}/></Link></div>
      </article>)}
      <CableFox/>
    </div>
    <p className="landing-role-note"><ShieldCheck size={15}/> Custom assets answer questions from reviewed context. The warehouse agent alone has the confirmed local ticket workflow.</p>
  </section>;
}
