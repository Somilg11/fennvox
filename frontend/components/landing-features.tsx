import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EditorialBackdrop } from "./editorial-art";

/** One comic page: interlocking panels, real product screens, and a fox that ignores the frames. */
export function LandingFeatures() {
  return (
    <section id="features" className="product-container feature-showcase" aria-labelledby="features-title">
      <header className="gallery-intro">
        <h2 id="features-title">
          Built for noise,
          <br />
          haste and doubt.
        </h2>
        <p>Fast enough to talk to, strict enough to trust with a maintenance log.</p>
      </header>
      <div className="comic-page">
        <EditorialBackdrop scene="features" />
        <article className="comic-frame frame-say" data-reveal>
          <div className="frame-shape"><div className="frame-paper" /></div>
          <Image className="frame-art" src="/illustrations/landing/hero.webp" width={1500} height={833} unoptimized alt="The Fennvox fox reports a stopped conveyor over a radio." />
          <div className="frame-copy">
            <h3>See it. Say it.</h3>
            <p>Mix Hindi and English in one sentence. Equipment codes, faults and urgency come out of ordinary speech.</p>
          </div>
        </article>
        <article className="comic-frame frame-check" data-reveal>
          <div className="frame-shape"><div className="frame-paper">
            <Image className="frame-screen" src="/illustrations/screen-checks.webp" width={1088} height={420} sizes="560px" alt="Example tool activity: equipment CV-04 verified, existing tickets checked." />
          </div></div>
          <div className="frame-copy">
            <h3>Checks first. Writes once.</h3>
            <p>If a machine already has a ticket, you hear about that one. No duplicate is opened.</p>
          </div>
        </article>
        <article className="comic-frame frame-yes" data-reveal>
          <div className="frame-shape"><div className="frame-paper">
            <Image className="frame-screen" src="/illustrations/screen-draft.webp" width={1088} height={616} sizes="520px" alt="Example maintenance ticket draft for Conveyor 04, awaiting approval." />
          </div></div>
          <Image className="frame-peek" src="/illustrations/landing/peek.webp" width={480} height={411} unoptimized alt="" />
          <div className="frame-copy">
            <h3>Nothing moves without a yes.</h3>
            <p>Confirm on screen or by voice. The server refuses any ticket you have not confirmed.</p>
          </div>
        </article>
        <article className="comic-frame frame-desk" data-reveal>
          <div className="frame-shape"><div className="frame-paper" /></div>
          <Image className="frame-art" src="/illustrations/landing/desk.webp" width={1400} height={788} unoptimized alt="The Fennvox fox works on a laptop beside a small server rack and a microphone." />
          <div className="frame-copy">
            <h3>Runs from your own desk.</h3>
            <p>Records and evidence stay on your computer. Use Sarvam for cloud speech, or the local speech pipeline.</p>
            <Link href="/playground?view=architecture">See the engine <ArrowRight size={15} /></Link>
          </div>
        </article>
      </div>
    </section>
  );
}
