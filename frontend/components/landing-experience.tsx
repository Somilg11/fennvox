"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowUp,
} from "lucide-react";
import { LandingMetrics } from "./landing-metrics";
import { ProviderStrip } from "./landing-hero";
import { LandingStory } from "./landing-story";
import { LandingQuestions } from "./landing-questions";
import { LandingTrust } from "./landing-trust";
import { LandingUseCases } from "./landing-use-cases";
import { EditorialBackdrop, FennecPeek } from "./editorial-art";
import { LandingFeatures } from "./landing-features";
import { LandingNav } from "./landing-nav";
import { attachLandingMotion } from "@/lib/landing-motion";
import { LandingOrb } from "./landing-orb";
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
                <FennecPeek delay={0.8}/>
                <Link className="landing-ink-button filled" href="/playground">Open playground <ArrowRight size={14}/></Link>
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
              width={2880} height={1680} sizes="(max-width: 760px) 92vw, 1100px" priority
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
        <LandingStory />
        <LandingUseCases />
        <section className="voice-band" aria-labelledby="voice-story-title">
          <div className="product-container landing-voice-story">
            <div className="voice-story-copy">
              <h2 id="voice-story-title">Talk over it.<br/>It will stop.</h2>
              <p>Real conversations are messy. Correct yourself halfway through a reply: Fennvox drops the old answer, clears the queued audio and listens again.</p>
              <ul className="voice-band-facts">
                <li><strong>Cut in</strong> New speech cancels the reply in progress.</li>
                <li><strong>Change it</strong> A correction withdraws the draft you were about to confirm.</li>
                <li><strong>Look back</strong> Every turn, check and outcome stays in Session history.</li>
              </ul>
              <Link className="landing-ink-button on-dark" href="/playground?view=playground">Start talking <ArrowRight size={14}/></Link>
            </div>
            <div className="voice-story-art"><LandingOrb /></div>
          </div>
        </section>
        <LandingMetrics />
        <LandingFeatures />
        <LandingTrust />
        <LandingQuestions />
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
                <FennecPeek delay={1.5}/>
                <Link className="landing-ink-button filled" href="/playground">
                  Open playground <ArrowRight size={14}/>
                </Link>
              </span>
              <Link className="landing-ink-button outlined" href="/playground?view=architecture">
                Explore engine <ArrowRight size={13} />
              </Link>
            </div>
          </div>
          <div className="final-mascot-art" aria-hidden="true">
            <Image src="/illustrations/landing/cta.webp" unoptimized width={1500} height={920} alt="" sizes="(max-width: 760px) 92vw, 600px"/>
          </div>
        </section>
        <section className="landing-skyline" aria-labelledby="skyline-title">
          <div className="product-container skyline-copy">
            <h2 id="skyline-title">For the work that happens away from a keyboard.</h2>
            <p>From a warehouse floor to a reception desk, make it easier to ask, report and review.</p>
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
              <p>Say what is wrong. Check what it found. Decide what happens.</p>
              <Link className="landing-ink-button on-dark" href="/playground">Open playground <ArrowRight size={15}/></Link>
            </div>
            <nav className="footer-link-group" aria-label="This page">
              <h2>This page</h2>
              <a href="#how-it-works">How it works</a>
              <a href="#use-cases">Use cases</a>
              <a href="#features">Features</a>
              <a href="#trust">Limits</a>
              <a href="#questions">Questions</a>
            </nav>
            <nav className="footer-link-group" aria-label="Workspace">
              <h2>Workspace</h2>
              <Link href="/playground?view=playground">Voice playground</Link>
              <Link href="/playground?view=assets">Agent assets</Link>
              <Link href="/playground?view=history">Session history</Link>
              <Link href="/playground?view=analytics">Analytics</Link>
              <Link href="/playground?view=permissions">Permissions</Link>
            </nav>
            <nav className="footer-link-group" aria-label="Engine">
              <h2>Engine</h2>
              <Link href="/playground?view=architecture">Architecture</Link>
              <Link href="/playground?view=architecture&amp;tab=protocol">Audio contract</Link>
              <Link href="/playground?view=architecture&amp;tab=roadmap">Delivery gates</Link>
              <Link href="/playground?view=usage">Usage &amp; metrics</Link>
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
