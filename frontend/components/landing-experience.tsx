"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Menu,
  X,
  Radio,
} from "lucide-react";
import { LandingMetrics } from "./landing-metrics";
import { ProviderStrip } from "./landing-hero";
import { LandingUseCases } from "./landing-use-cases";
import { EditorialBackdrop } from "./editorial-art";
import { LandingCapabilities } from "./landing-showcase";
import { attachLandingMotion } from "@/lib/landing-motion";
import { LandingOrb } from "./landing-orb";
import { MascotPeek } from "./ui/fenn-mascot";
import { useRemote } from "@/components/operations-data";
import { useVoice, type Health } from "@/lib/use-voice";
export function LandingExperience() {
  const router = useRouter();
  const page = useRef<HTMLDivElement>(null);
  useEffect(
    () => (page.current ? attachLandingMotion(page.current) : undefined),
    [],
  );
  const voice = useVoice();
  const health = useRemote<Health>("health");
  const [mobileNav, setMobileNav] = useState(false);
  function openWorkspace() {
    voice.end();
    router.push("/playground");
  }
  return (
    <div ref={page} className="product-landing landing-composed landing-light">
      <div className="landing-reading-progress" aria-hidden="true" />
      <a className="skip-link" href="#product-content">
        Skip to content
      </a>
      <header className="fennvox-site-nav">
        <div className="product-header">
          <Link href="/" className="product-brand" aria-label="fennvox home">
            <Image src="/brand/fennvox-mark.png" unoptimized alt="" width={30} height={30} priority/>
            <span>fennvox<span>.</span></span>
          </Link>
          <nav className="landing-quick-nav" aria-label="Landing navigation">
            <a href="#use-cases">Use cases</a>
            <Link href="/playground?view=architecture">Engine</Link>
            <a href="#capabilities-title">Features</a>
            <a href="#metrics-gallery-title">Metrics</a>
          </nav>
          <button className="landing-ink-button outlined nav-playground" type="button" onClick={openWorkspace}>
            Open playground <ArrowRight size={14}/>
          </button>
          <button className="landing-mobile-toggle" type="button" aria-expanded={mobileNav} aria-controls="landing-mobile-nav" aria-label={mobileNav ? "Close navigation" : "Open navigation"} onClick={()=>setMobileNav(v=>!v)}><Menu className="mobile-menu-icon" size={23}/><X className="mobile-close-icon" size={23}/></button>
        </div>
        <nav id="landing-mobile-nav" aria-label="Mobile navigation" className="landing-mobile-nav" data-open={mobileNav} inert={!mobileNav || undefined} aria-hidden={!mobileNav} onKeyDown={e=>{if(e.key==="Escape")setMobileNav(false)}}>
          <div className="landing-mobile-nav-inner"><div className="landing-mobile-nav-menu">
          <a href="#use-cases" onClick={()=>setMobileNav(false)}>Use cases</a>
          <Link href="/playground?view=architecture" onClick={()=>setMobileNav(false)}>Engine</Link>
          <a href="#capabilities-title" onClick={()=>setMobileNav(false)}>Features</a>
          <a href="#metrics-gallery-title" onClick={()=>setMobileNav(false)}>Metrics</a>
          <button className="landing-ink-button filled" type="button" onClick={()=>{setMobileNav(false);openWorkspace()}}>Open playground <ArrowRight size={14}/></button>
          </div></div>
        </nav>
      </header>
      <main id="product-content">
        <section
          id="voice"
          className="product-hero product-container"
          data-voice-mode="preview"
        >
          <div className="product-hero-copy hero-editorial-copy">
            <div className="product-eyebrow">
              <Radio size={12} />
              VOICE-TO-ACTION FOR FRONTLINE TEAMS
            </div>
            <h1>
              Spoken reports.
              <br />
              Verified action<span>.</span>
            </h1>
            <p>
              Build voice agents around the way people work. Report incidents,
              ask questions and verify the next step in English, Hindi or Hinglish.
            </p>
            <div className="product-hero-actions">
              <span className="mascot-anchor sponsor-anchor">
                <MascotPeek expression="welcome" delay={0.8}/>
                <button className="landing-ink-button filled" type="button" onClick={openWorkspace}>Open playground <ArrowRight size={14}/></button>
              </span>
              <Link className="landing-ink-button outlined" href="/playground?view=architecture">Explore the engine <ArrowRight size={13}/></Link>
            </div>
          </div>
          <ProviderStrip/>
        </section>
        <section
          id="engine-gallery"
          className="engine-gallery product-container"
          aria-labelledby="engine-gallery-title"
        >
          <div className="editorial-stage editorial-stage-engine"><EditorialBackdrop scene="engine"/>
            <Image className="hero-dashboard-image"
              src="/illustrations/workspace-preview.webp"
              alt="Illustrative Fennvox voice playground showing a Hinglish equipment report, verified conveyor and ticket lookups, and a maintenance draft awaiting human confirmation."
              width={2880} height={1680} unoptimized priority
            />
          </div>
          <header className="gallery-intro" data-reveal>
            <div>
              <span className="product-section-number">
                THE WORKSPACE, UP CLOSE
              </span>
              <h2 id="engine-gallery-title">
                Every turn. In full context.
              </h2>
            </div>
            <p>
              A conversation, verified equipment evidence and a proposed action in one workspace. This illustration uses sample data; try the real tools in the playground.
            </p>
          </header>
        </section>
        <LandingUseCases />
        <section className="product-container landing-voice-story" aria-labelledby="voice-story-title">
          <div className="voice-story-art"><LandingOrb /></div>
          <div className="voice-story-copy">
            <span className="use-case-kicker">A conversation, not a form</span>
            <h2 id="voice-story-title">Speak naturally.<br/>Stay in control.</h2>
            <p>Fennvox listens, thinks and responds with the context you choose. Interrupt when you need to, inspect what happened, and approve any proposed maintenance action yourself.</p>
            <ol className="voice-story-steps">
              <li><span>01</span> Choose or create an agent context</li>
              <li><span>02</span> Speak or type in the playground</li>
              <li><span>03</span> Review the transcript and action evidence</li>
            </ol>
          </div>
        </section>
        <LandingMetrics />
        <LandingCapabilities speechBackend={health.data?.speech_backend} />
        <section className="product-container product-final" data-reveal>
          <div className="final-invitation">
            <span className="product-section-number">
              YOUR NEXT CONVERSATION
            </span>
            <h2>
              Give your voice
              <br />
              somewhere to go.
            </h2>
            <p>
              Build a voice agent around your work. Speak naturally, inspect the evidence and keep the final decision.
            </p>
            <div className="final-actions">
              <span className="mascot-anchor final-cta-anchor">
                <MascotPeek expression="success" delay={1.5}/>
                <button className="landing-ink-button filled" type="button" onClick={openWorkspace}>
                  Open playground <ArrowRight size={14}/>
                </button>
              </span>
              <Link className="landing-ink-button outlined" href="/playground?view=architecture">
                Explore engine <ArrowRight size={13} />
              </Link>
            </div>
          </div>
          <div className="final-mascot-art" aria-hidden="true">
            <Image src="/illustrations/verified-cta-ink.webp" width={1500} height={920} alt="" unoptimized/>
          </div>
        </section>
        <section className="landing-skyline" aria-labelledby="skyline-title">
          <div className="product-container skyline-copy">
            <span className="use-case-kicker">Made for real conversations</span>
            <h2 id="skyline-title">For the work that happens away from a keyboard.</h2>
            <p>From a warehouse floor to a reception desk, make it easier to ask, report and review.</p>
          </div>
          <Image src="/illustrations/frontline-panorama-ink.webp" width={2172} height={700} alt="" unoptimized/>
        </section>
      </main>
      <footer className="landing-site-footer">
        <div className="product-container footer-inner">
          <div className="footer-columns">
            <div className="footer-link-group">
              <h2>Product</h2>
              <a href="#use-cases">Use cases</a>
              <Link href="/playground?view=architecture">Explore the engine</Link>
              <Link href="/playground?view=playground">Voice playground</Link>
              <Link href="/playground?view=assets">Agent assets</Link>
            </div>
            <div className="footer-link-group">
              <h2>Workspace</h2>
              <Link href="/playground?view=overview">Overview</Link>
              <Link href="/playground?view=history">Session history</Link>
              <Link href="/playground?view=analytics">Analytics</Link>
              <Link href="/playground?view=usage">Usage &amp; metrics</Link>
            </div>
            <div className="footer-link-group">
              <h2>Developer</h2>
              <Link href="/playground?view=architecture">Architecture</Link>
              <Link href="/playground?view=architecture&amp;tab=protocol">Audio contract</Link>
              <Link href="/playground?view=architecture&amp;tab=roadmap">Delivery gates</Link>
              <Link href="/playground?view=permissions">Permissions</Link>
            </div>
            <div className="footer-link-group">
              <h2>Support</h2>
              <a href="https://buymeacoffee.com/gsomil" target="_blank" rel="noopener noreferrer">Sponsor Fennvox</a>
              <a href="#voice">Back to top <ArrowRight size={12}/></a>
            </div>
            <div className="footer-brand-block">
              <Link href="/" className="product-brand" aria-label="Fennvox home">
                <Image src="/brand/fennvox-mark.png" alt="" unoptimized width={42} height={42}/>
                <span>fennvox.</span>
              </Link>
              <p>A conversation.<br/> A clear next step.</p>
              <span>Built for inspectable voice and actions.</span>
            </div>
          </div>
          <div className="landing-footer-meta">
            <div className="footer-technology-links">
              <span>Built with</span>
              <a href="https://www.python.org/" target="_blank" rel="noreferrer">Python</a>
              <a href="https://fastapi.tiangolo.com/" target="_blank" rel="noreferrer">FastAPI</a>
              <a href="https://nextjs.org/" target="_blank" rel="noreferrer">Next.js</a>
              <a href="https://react.dev/" target="_blank" rel="noreferrer">React</a>
              <a href="https://www.sqlite.org/" target="_blank" rel="noreferrer">SQLite</a>
            </div>
            <span>© 2026 Fennvox</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
