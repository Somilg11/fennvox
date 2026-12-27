"use client";
import Image from "next/image";
import { useState } from "react";
import { Check, FileText, Mic, Radio, Search, ShieldCheck } from "lucide-react";

/* Replies follow the engine's own wording. Hinglish input currently receives Hindi replies. */
const stories = [
  {
    id: "en",
    label: "English",
    lang: "en",
    replyLang: "en",
    report: "CV-04 is making a grinding noise. High urgency.",
    checked: "There are no existing tickets for this asset.",
    drafted: "Say confirm ticket to create it, or review it on screen.",
  },
  {
    id: "hi",
    label: "हिन्दी",
    lang: "hi",
    replyLang: "hi",
    report: "CV-04 से घिसने की आवाज़ आ रही है। प्राथमिकता high है।",
    checked: "इस उपकरण के लिए पहले से 0 टिकट हैं।",
    drafted: "जाँचकर Confirm ticket बटन दबाइए।",
  },
  {
    id: "hinglish",
    label: "Hinglish",
    lang: "hi-Latn",
    replyLang: "hi",
    report: "CV-04 se grinding noise aa rahi hai. Urgency high hai.",
    checked: "इस उपकरण के लिए पहले से 0 टिकट हैं।",
    drafted: "जाँचकर Confirm ticket बटन दबाइए।",
  },
] as const;

/** Four comic panels follow one report from speech to a confirmed ticket. */
export function LandingStory() {
  const [selected, setSelected] = useState<(typeof stories)[number]["id"]>("en");
  const story = stories.find((item) => item.id === selected) ?? stories[0];
  return (
    <section id="how-it-works" className="product-container landing-story" aria-labelledby="story-title">
      <header className="gallery-intro">
        <h2 id="story-title">
          One report.
          <br />
          Four moves.
        </h2>
        <div className="story-language">
          <p>Say it the way you would say it on the floor. Pick a language to see the same report.</p>
          <div role="group" aria-label="Example language">
            {stories.map((item) => (
              <button
                key={item.id}
                type="button"
                lang={item.lang}
                aria-pressed={selected === item.id}
                onClick={() => setSelected(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <ol className="story-strip">
        <li>
          <h3>You say it</h3>
          <div className="story-scene">
            <p className="story-bubble" key={story.id} lang={story.lang}>
              {story.report}
            </p>
            <span className="story-source"><Mic size={14} /> Technician</span>
          </div>
          <p>Speak or type, in one breath. No form to open and no menu to work through.</p>
        </li>
        <li>
          <h3>It checks</h3>
          <div className="story-scene">
            <dl className="story-record">
              <div><dt><Search size={13} /> Conveyor 04</dt><dd>Verified</dd></div>
              <div><dt><FileText size={13} /> Open tickets</dt><dd>0</dd></div>
            </dl>
            <p className="story-reply" lang={story.replyLang}><Radio size={13} /> {story.checked}</p>
          </div>
          <p>The equipment is matched to a stored record, and open tickets are read before anything is written.</p>
        </li>
        <li>
          <h3>It drafts</h3>
          <div className="story-scene">
            <dl className="story-record story-draft">
              <div><dt>Equipment</dt><dd>CV-04</dd></div>
              <div><dt>Urgency</dt><dd>High, as reported</dd></div>
              <div><dt>Status</dt><dd>Draft</dd></div>
            </dl>
            <p className="story-reply" lang={story.replyLang}><Radio size={13} /> {story.drafted}</p>
          </div>
          <p>Your words and your urgency go in unchanged. If something is missing, it asks.</p>
        </li>
        <li>
          <h3>You decide</h3>
          <div className="story-scene story-decision">
            <Image src="/illustrations/landing/success.webp" width={58} height={58} alt="" unoptimized />
            <span className="story-confirm"><ShieldCheck size={15} /> Confirm ticket</span>
            <span className="story-created"><Check size={14} /> Ticket created</span>
          </div>
          <p>The ticket exists only after you confirm this exact draft. Change your mind and it is dropped.</p>
        </li>
      </ol>
      <p className="story-note">Example conversation with synthetic warehouse equipment.</p>
    </section>
  );
}
