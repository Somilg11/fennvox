import Image from "next/image";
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
        <p>Easy for the person at the machine. Clear for the person who fixes it.</p>
      </header>
      <div className="comic-page">
        <EditorialBackdrop scene="features" />
        <article className="comic-frame frame-say" data-reveal>
          <div className="frame-shape"><div className="frame-paper" /></div>
          <Image className="frame-art" src="/illustrations/landing/hero.webp" width={1500} height={833} unoptimized alt="The Fennvox fox reports a stopped conveyor over a radio." />
          <div className="frame-copy">
            <h3>See it. Say it.</h3>
            <p>Mix Hindi and English in one sentence. The machine, the fault and the urgency come out of ordinary speech.</p>
          </div>
        </article>
        <article className="comic-frame frame-check" data-reveal>
          <div className="frame-shape"><div className="frame-paper">
            <Image className="frame-screen" src="/illustrations/app-light-open-tickets.webp" width={1088} height={420} sizes="560px" alt="Two example tickets on the board: Forklift 12, critical urgency, and Conveyor 04, high urgency." />
          </div></div>
          <div className="frame-copy">
            <h3>One problem. One ticket.</h3>
            <p>If the machine already has an open ticket, the caller hears about that one. No duplicates.</p>
          </div>
        </article>
        <article className="comic-frame frame-yes" data-reveal>
          <div className="frame-shape"><div className="frame-paper">
            <Image className="frame-screen" src="/illustrations/app-light-confirm.webp" width={1088} height={616} sizes="520px" alt="Example ticket for CV-04 on the call page, with a Hinglish button that means: Yes, send it." />
          </div></div>
          <Image className="frame-peek" src="/illustrations/landing/peek.webp" width={480} height={411} unoptimized alt="" />
          <div className="frame-copy">
            <h3>Nothing is sent without a yes.</h3>
            <p>Say yes or tap yes. The server refuses any ticket the caller has not confirmed.</p>
          </div>
        </article>
        <article className="comic-frame frame-desk" data-reveal>
          <div className="frame-shape"><div className="frame-paper" /></div>
          <Image className="frame-art" src="/illustrations/landing/desk.webp" width={1400} height={788} unoptimized alt="The Fennvox fox works on a laptop beside a small server rack and a microphone." />
          <div className="frame-copy">
            <h3>Your team marks it done.</h3>
            <p>Everyone can see the board. Only a signed-in admin can finish a ticket, with a note on what was fixed.</p>
          </div>
        </article>
      </div>
    </section>
  );
}
