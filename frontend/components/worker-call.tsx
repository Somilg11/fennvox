"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Phone, PhoneOff } from "lucide-react";
import { VoiceOrb } from "@/components/ui/voice-orb";
import { CALL_TEXT } from "@/lib/call-text";
import { audioLevel, engineOrbState } from "@/lib/orb-geometry.mjs";
import { api, useVoice, type Caller, type Health } from "@/lib/use-voice";
import { cleanPhone } from "@/lib/voice-connection.mjs";
import { languageOptions, type VoiceLanguage } from "@/lib/voice-language.mjs";
import { FloorHeader } from "./floor-header";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Phones lock after a few seconds without a touch, which would cut the call. */
function useAwake(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.hidden) return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (over) void next?.release();
      else lock = next;
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [active]);
}

/** Remembered on this phone only, so a worker types them once. */
function savedCaller(): Caller {
  try {
    const saved = JSON.parse(localStorage.getItem("fennvox-caller") || "{}");
    return { name: String(saved.name || ""), phone: String(saved.phone || "") };
  } catch {
    return { name: "", phone: "" };
  }
}

export function WorkerCall({ company }: { company: string }) {
  const voice = useVoice();
  const [health, setHealth] = useState<Health | null>(null);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [badLink, setBadLink] = useState(false);
  const [caller, setCaller] = useState<Caller>({ name: "", phone: "" });
  const [invalid, setInvalid] = useState(false);
  // Two screens: who is calling, then the call button.
  const [introduced, setIntroduced] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const { setLanguage, analyser, outputAnalyser } = voice;
  useEffect(() => {
    let active = true;
    api<Health>("health")
      .then((value) => {
        if (!active) return;
        setHealth(value);
        const saved = localStorage.getItem("fennvox-language");
        if (saved && value.languages?.includes(saved)) setLanguage(saved);
      })
      // Starting a call checks again and explains the problem.
      .catch(() => {});
    api<{ name: string }>(`companies/${encodeURIComponent(company)}`)
      .then((value) => {
        if (!active) return;
        setCompanyName(value.name);
        setCaller(savedCaller());
        // Lets the installed app and a bare /report address find the way back.
        localStorage.setItem("fennvox-company", company);
      })
      .catch((reason: { status?: number }) => active && setBadLink(reason.status === 404));
    return () => {
      active = false;
    };
  }, [setLanguage, company]);
  useEffect(() => {
    if (!voice.connected) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [voice.connected]);
  useAwake(voice.connected);
  const samples = useRef(new Uint8Array(128));
  const phase = engineOrbState(voice.state, voice.connected);
  const sampleLevel = useCallback(() => {
    const source = phase === "speaking" ? outputAnalyser.current : analyser.current;
    if (!source) return 0;
    source.getByteTimeDomainData(samples.current);
    return audioLevel(samples.current);
  }, [phase, analyser, outputAnalyser]);

  const languages = languageOptions(health);
  const language = (voice.language || health?.language || "en-IN") as VoiceLanguage;
  const text = CALL_TEXT[language];
  const inCall = voice.connected || voice.state === "connecting";
  const lines = voice.transcript.slice(-3);
  const draft = voice.ticket ? null : voice.draft;
  const sending = draft !== null && confirmed === draft.id && !voice.problem;
  const outcome = inCall ? null : voice.ticket ? "sent" : draft ? "not-sent" : null;
  const introduce = () => {
    const name = caller.name.trim();
    const phone = cleanPhone(caller.phone);
    setInvalid(name.length < 2 || !phone);
    if (name.length < 2 || !phone) return;
    localStorage.setItem("fennvox-caller", JSON.stringify({ name, phone }));
    setCaller({ name, phone });
    setIntroduced(true);
  };
  const start = () => {
    setConfirmed(null);
    void voice.start(company, caller);
  };
  const board = `/board/${company}`;
  if (badLink)
    return (
      <div className="floor call-page" lang={text.lang}>
        <FloorHeader />
        <main className="call-main"><p className="call-notice" role="alert">{text.badLink}</p></main>
      </div>
    );
  return (
    <div className="floor call-page" lang={text.lang}>
      <FloorHeader link={{ href: board, label: text.board }} />
      <main className="call-main" data-in-call={inCall}>
        {!inCall && (
          <>
            {outcome === "sent" ? (
              <section className="call-result" role="status">
                <span className="call-tick"><Check size={34} strokeWidth={3} /></span>
                <h1>{text.sent}</h1>
                <p>{voice.ticket}. {text.sentHint}</p>
              </section>
            ) : (
              <section className="call-intro">
                {companyName && <p className="call-company" lang="en">{companyName}</p>}
                <h1>{introduced ? text.title : text.who}</h1>
                <p>{introduced ? text.hint : text.why}</p>
                {introduced && <p className="call-example">{text.example}</p>}
              </section>
            )}
            {outcome === "not-sent" && !voice.problem && <p className="call-notice" role="status">{text.notSent}</p>}
          </>
        )}
        {inCall && (
          <section className="call-live">
            <VoiceOrb state={phase} sampleLevel={sampleLevel} size={210} dots={520} accent="#c8702f" label="" />
            <p className="call-state" role="status">{text.states[voice.state] ?? text.states.listening}</p>
            <div className="call-lines" role="log" aria-label={text.helper}>
              {lines.map((line) => (
                <p key={`${line.at}-${line.role}`} data-role={line.role}>
                  <strong>{line.role === "user" ? text.you : text.helper}</strong> {line.text}
                </p>
              ))}
            </div>
            {draft && (
              <div className="call-draft">
                <h2>{text.check}</h2>
                <p><strong>{draft.asset_id}</strong> · {text.urgency[draft.reported_urgency] ?? draft.reported_urgency}</p>
                <p>{draft.issue}</p>
                <button
                  type="button"
                  className="ink-button filled"
                  disabled={sending}
                  onClick={() => {
                    setConfirmed(draft.id);
                    voice.confirm();
                  }}
                >
                  <Check size={20} /> {sending ? text.sending : text.yes}
                </button>
              </div>
            )}
            {voice.ticket && <p className="call-sent" role="status"><Check size={18} strokeWidth={3} /> {text.sent}: {voice.ticket}</p>}
          </section>
        )}
        {invalid && !inCall && <p className="call-notice" role="alert">{text.problems.caller}</p>}
        {voice.problem && <p className="call-notice" role="alert">{text.problems[voice.problem]}</p>}
        <form
          className="call-actions"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (inCall) voice.end();
            else if (introduced) start();
            else introduce();
          }}
        >
          {!introduced && (
            <div className="call-caller">
              <label>{text.name}
                <input name="name" autoComplete="name" maxLength={60} value={caller.name} onChange={(event) => setCaller({ ...caller, name: event.target.value })} />
              </label>
              <label>{text.phone}
                <input name="tel" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={caller.phone} onChange={(event) => setCaller({ ...caller, phone: event.target.value })} />
              </label>
            </div>
          )}
          {!introduced && <button type="submit" className="ink-button filled call-next">{text.next}</button>}
          {introduced && <button
            type="submit"
            className="call-button"
            data-action={inCall ? "end" : "start"}
          >
            {inCall ? <PhoneOff size={28} /> : <Phone size={28} />}
            <span>{inCall ? text.end : outcome === "sent" ? text.again : text.start}</span>
            {voice.connected && <time>{clock(seconds)}</time>}
          </button>}
          {introduced && !inCall && (
            <p className="call-as">
              {caller.name}, {caller.phone}
              <button type="button" onClick={() => setIntroduced(false)}>{text.change}</button>
            </p>
          )}
          {!inCall && languages.length > 1 && (
            <div className="floor-switch" role="group" aria-label="Language">
              {languages.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  lang={CALL_TEXT[item.value].lang}
                  aria-pressed={language === item.value}
                  onClick={() => {
                    setLanguage(item.value);
                    localStorage.setItem("fennvox-language", item.value);
                  }}
                >
                  {{ "en-IN": "English", "hi-IN": "हिन्दी", hinglish: "Hinglish" }[item.value]}
                </button>
              ))}
            </div>
          )}
          {outcome === "sent" && <Link className="call-board-link" href={board}>{text.board}</Link>}
        </form>
      </main>
    </div>
  );
}
