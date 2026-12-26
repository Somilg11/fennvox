"use client";

import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useState } from "react";

const providers = [
  {name:"Sarvam", slug:"sarvam", width:118, height:26},
  {name:"Groq", slug:"groq", width:72, height:27},
  {name:"Gemini", slug:"gemini", width:106, height:26},
  {name:"OpenAI", slug:"openai", width:98, height:27},
] as const;

export function ProviderStrip() {
  const [paused,setPaused] = useState(false);
  return <div className="hero-provider-strip" data-paused={paused}>
    <div className="hero-provider-label">
      <span>Compatible model providers</span>
      <button className="hero-marquee-toggle" type="button" aria-label={paused?"Resume provider marquee":"Pause provider marquee"} onClick={()=>setPaused(value=>!value)}>
        {paused?<Play size={12}/>:<Pause size={12}/>}
      </button>
    </div>
    <div className="hero-provider-viewport">
      <div className="hero-provider-track">
        {[false,true].map(duplicate=><ul key={String(duplicate)} className={duplicate?"hero-provider-copy":undefined} aria-hidden={duplicate||undefined} aria-label={duplicate?undefined:"Configurable conversation model providers"}>
          {providers.map(({name,slug,width,height})=><li key={slug}><Image src={`/brand/providers/${slug}.svg`} width={width} height={height} alt={duplicate?"":name} unoptimized/></li>)}
        </ul>)}
      </div>
    </div>
  </div>;
}
