import Link from "next/link";
import { ArrowRight, Ban, Check, Hand } from "lucide-react";

const limits = [
  {
    title: "It does alone",
    icon: Check,
    items: ["Find the machine", "Look for an open ticket", "Write a draft and read it back"],
  },
  {
    title: "It asks first",
    icon: Hand,
    items: ["Send the ticket", "Fill in a missing fault or urgency", "Choose between two matching machines"],
  },
  {
    title: "It never does",
    icon: Ban,
    items: ["Save microphone audio", "Open two tickets for one machine", "Mark a ticket done"],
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
        <p>The server enforces these rules, not the AI. An admin can switch any step off, and the helper stops there and says why.</p>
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
          Transcripts and tickets are kept in a database on your computer, separate for each company. The board shows tickets and names, never transcripts or phone numbers.
        </p>
        <Link className="landing-ink-button outlined" href="/admin">
          Admin sign in <ArrowRight size={13} />
        </Link>
      </div>
    </section>
  );
}
