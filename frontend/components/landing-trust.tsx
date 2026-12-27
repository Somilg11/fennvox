import Link from "next/link";
import { ArrowRight, Ban, Check, Hand } from "lucide-react";

const limits = [
  {
    title: "It does alone",
    icon: Check,
    items: ["Look up equipment", "Read existing tickets", "Prepare a draft for review"],
  },
  {
    title: "It asks you first",
    icon: Hand,
    items: ["Create a maintenance ticket", "Fill in a missing issue or urgency", "Choose between two matching machines"],
  },
  {
    title: "It never does",
    icon: Ban,
    items: ["Save raw microphone audio", "Open a second ticket for the same machine", "Turn on a tool you switched off"],
  },
];

export function LandingTrust() {
  return (
    <section id="trust" className="product-container landing-trust" aria-labelledby="trust-title">
      <header className="gallery-intro">
        <h2 id="trust-title">
          The limits are
          <br />
          part of the product.
        </h2>
        <p>The server enforces these rules, not the prompt. Switch any tool off and the agent stops there and tells you why.</p>
      </header>
      <div className="trust-ledger">
        {limits.map(({ title, icon: Icon, items }) => (
          <div key={title}>
            <h3><Icon size={20} aria-hidden="true" /> {title}</h3>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </div>
      <div className="trust-data">
        <p>
          <strong>Where your words go.</strong> With Sarvam, speech and transcripts are processed in its cloud.
          With local speech, audio stays on your computer and only text reaches the language model you choose.
          Transcripts, drafts and tickets are kept in a database on your machine.
        </p>
        <Link className="landing-ink-button outlined" href="/playground?view=permissions">
          Review permissions <ArrowRight size={13} />
        </Link>
      </div>
    </section>
  );
}
