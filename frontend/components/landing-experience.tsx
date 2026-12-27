"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowUp,
} from "lucide-react";
import { ProviderStrip } from "./landing-hero";
import { LandingStory } from "./landing-story";
import { LandingQuestions } from "./landing-questions";
import { LandingTrust } from "./landing-trust";
import { LandingUseCases } from "./landing-use-cases";
import { EditorialBackdrop, FennecPeek } from "./editorial-art";
import { LandingFeatures } from "./landing-features";
import { LandingMetrics } from "./landing-metrics";
import { DEMO_MODE, DEVELOPER_MODE } from "@/lib/developer-mode";
import { LandingNav } from "./landing-nav";
import { attachLandingMotion } from "@/lib/landing-motion";
import { LandingOrb } from "./landing-orb";
/** A public demo takes no new companies, so its buttons lead to the viewer sign-in. */
const START = DEMO_MODE ? { href: "/admin", label: "Explore the demo" } : { href: "/admin#new", label: "Add your company" };

export function LandingExperience() {
  const page = useRef<HTMLDivElement>(null);
  useEffect(
    () => (page.current ? attachLandingMotion(page.current) : undefined),
    [],
  );
  return (
    <div ref={page} className="product-landing landing-composed landing-light">
      <div className="landing-reading-progress" aria-hidden="true" />
      <a className="skip-link" href="#product-content">
        Skip to content
      </a>
      <LandingNav />
      <main id="product-content">
        <section
          id="voice"
          className="product-hero product-container"
          data-voice-mode="preview"
        >
          <div className="product-hero-copy hero-editorial-copy">
            <h1>
              Machine broken?
              <br />
              Just say it<span>.</span>
            </h1>
            <p>
              A voice helpdesk for factories and warehouses. Workers open your company link and
              talk in Hindi, English or both. The maintenance team gets a clear ticket.
            </p>
            <div className="product-hero-actions">
              <span className="mascot-anchor sponsor-anchor">
                <FennecPeek delay={0.8}/>
                <Link className="landing-ink-button filled" href={START.href}>{START.label} <ArrowRight size={14}/></Link>
              </span>
              <a className="landing-ink-button outlined" href="#how-it-works">See how it works <ArrowRight size={13}/></a>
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
              src="/illustrations/app-light-board-and-call.webp"
              alt="The Fennvox ticket board with open and finished tickets, beside a phone showing a call where a worker is asked to check a ticket before it is sent."
              width={2880} height={1680} sizes="(max-width: 760px) 92vw, 1100px" priority
            />
          </div>
          <header className="gallery-intro" data-reveal>
            <div>
              <h2 id="engine-gallery-title">
                One call in. One ticket out.
              </h2>
            </div>
            <p>
              The worker talks on a phone. The ticket lands on a board the whole floor can see. This is the real app in light mode, with example tickets.
            </p>
          </header>
        </section>
        <LandingStory />
        <LandingUseCases />
        <section className="voice-band" aria-labelledby="voice-story-title">
          <div className="product-container landing-voice-story">
            <div className="voice-story-copy">
              <h2 id="voice-story-title">Talk over it.<br/>It will stop.</h2>
              <p>Nobody talks like a form. Said the wrong machine? Cut in and correct it. Fennvox drops the old answer and listens again.</p>
              <ul className="voice-band-facts">
                <li><strong>Cut in</strong> New speech cancels the reply in progress.</li>
                <li><strong>Change it</strong> A correction withdraws the draft you were about to confirm.</li>
                <li><strong>Look back</strong> An admin can read every call: what was said, checked and raised.</li>
              </ul>
              <Link className="landing-ink-button on-dark" href={DEVELOPER_MODE ? "/admin?view=architecture" : START.href}>{DEVELOPER_MODE ? "See the engine" : "Try it"} <ArrowRight size={14}/></Link>
            </div>
            <div className="voice-story-art"><LandingOrb /></div>
          </div>
        </section>
        <LandingFeatures />
        {DEVELOPER_MODE && <LandingMetrics />}
        <LandingTrust />
        <LandingQuestions />
        <section className="product-container product-final" data-reveal>
          <div className="final-invitation">
            <span className="product-section-number">
              FOR THE NEXT BREAKDOWN
            </span>
            <h2>
              Stop walking.
              <br />
              Start talking.
            </h2>
            <p>
              No app to install and no login for the worker. One link, one button, one ticket.
            </p>
            <div className="final-actions">
              <span className="mascot-anchor final-cta-anchor">
                <FennecPeek delay={1.5}/>
                <Link className="landing-ink-button filled" href={START.href}>
                  {START.label} <ArrowRight size={14}/>
                </Link>
              </span>
              <Link className="landing-ink-button outlined" href="/admin">
                Admin sign in <ArrowRight size={13} />
              </Link>
            </div>
          </div>
          <div className="final-mascot-art" aria-hidden="true">
            <Image src="/illustrations/landing/cta.webp" unoptimized width={1500} height={920} alt="" sizes="(max-width: 760px) 92vw, 600px"/>
          </div>
        </section>
        <section className="landing-skyline" aria-labelledby="skyline-title">
          <div className="product-container skyline-copy">
            <h2 id="skyline-title">For the people who keep the line moving.</h2>
            <p>Hands full, machine down, no computer nearby. That is when reporting should be easiest.</p>
          </div>
          <Image src="/illustrations/landing/night.webp" width={3258} height={1050} alt="" sizes="100vw"/>
        </section>
      </main>
      <footer className="landing-site-footer">
        <div className="product-container footer-inner">
          <div className="footer-columns">
            <div className="footer-brand-block">
              <Link href="/" className="product-brand" aria-label="Fennvox home">
                <Image src="/brand/fennvox-mark.png" alt="" unoptimized width={46} height={46}/>
                <span>fennvox<span>.</span></span>
              </Link>
              <p>Say what is broken. Check the ticket. Get it fixed.</p>
              <Link className="landing-ink-button on-dark" href={START.href}>{START.label} <ArrowRight size={15}/></Link>
            </div>
            <nav className="footer-link-group" aria-label="This page">
              <h2>This page</h2>
              <a href="#how-it-works">How it works</a>
              <a href="#use-cases">Who uses it</a>
              <a href="#features">Features</a>
              <a href="#trust">Limits</a>
              <a href="#questions">Questions</a>
            </nav>
            <nav className="footer-link-group" aria-label="Open">
              <h2>Open</h2>
              <Link href={START.href}>{START.label}</Link>
              <Link href="/admin">Admin sign in</Link>
              <Link href="/report">Worker link</Link>
            </nav>
            {DEVELOPER_MODE && (
              <nav className="footer-link-group" aria-label="Developer">
                <h2>Developer</h2>
                <Link href="/admin?view=playground">Voice playground</Link>
                <Link href="/admin?view=analytics">Analytics</Link>
                <Link href="/admin?view=architecture">Engine architecture</Link>
              </nav>
            )}
            <nav className="footer-link-group" aria-label="Project">
              <h2>Project</h2>
              <a href="https://github.com/Somilg11/fennvox" target="_blank" rel="noopener noreferrer">Source code</a>
              <a href="https://buymeacoffee.com/gsomil" target="_blank" rel="noopener noreferrer">Sponsor Fennvox</a>
            </nav>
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
            <a className="footer-top" href="#voice">Back to top <ArrowUp size={14}/></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
