"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, AudioLines, Check, ClipboardList, MessageSquare, Mic, Phone, PhoneOff, Radio, Send, Ticket } from "lucide-react";
import { Button } from "@/components/ui/affect-button";
import { Badge } from "@/components/ui/badge";
import { FennMascot } from "@/components/ui/fenn-mascot";
import { VoiceOrb } from "@/components/ui/voice-orb";
import { CALL_TEXT } from "@/lib/call-text";
import { audioLevel, engineOrbState } from "@/lib/orb-geometry.mjs";
import { api, useVoice, type Caller, type Health } from "@/lib/use-voice";
import { cleanPhone } from "@/lib/voice-connection.mjs";
import { languageOptions, type VoiceLanguage } from "@/lib/voice-language.mjs";
import { FloorHeader } from "./floor-header";
import { useFloorTheme } from "./floor-theme";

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
  const light = useFloorTheme() === "light";
  const [health, setHealth] = useState<Health | null>(null);
  const [page, setPage] = useState<{ name: string; phone: string | null; board_link: string } | null>(null);
  const [tab, setTab] = useState<"orb" | "text">("orb");
  const [message, setMessage] = useState("");
  const log = useRef<HTMLDivElement>(null);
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
    api<NonNullable<typeof page>>(`links/call/${encodeURIComponent(company)}`)
      .then((value) => {
        if (!active) return;
        setPage(value);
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
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [voice.transcript, tab]);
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
  const last = voice.transcript.at(-1);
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
  if (badLink)
    return (
      <div className="contents" lang={text.lang}>
        <FloorHeader light={text.light} dark={text.dark} />
        <main className="desk-empty desk-center" role="alert">
          <FennMascot size={84} expression="no-results" />
          <strong>{text.badLink}</strong>
        </main>
      </div>
    );
  const status = voice.connected ? clock(seconds) : inCall ? text.states.connecting : page?.name;
  return (
    <div className="contents" lang={text.lang}>
      <FloorHeader light={text.light} dark={text.dark} link={page ? { href: `/board/${page.board_link}`, label: text.board, icon: <ClipboardList size={15} /> } : undefined} />
      <main className="call-main" data-in-call={inCall}>
        <section className="desk-panel call-card">
          <header className="desk-panel-head">
            <div><h2><Radio size={16} /> {text.helper}</h2></div>
            {status && <Badge tone={voice.connected ? "success" : "neutral"} dot live={voice.connected}>{status}</Badge>}
          </header>
          {!introduced ? (
            <form
              className="call-who"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                introduce();
              }}
            >
              <FennMascot size={84} expression="welcome" />
              <h1>{text.who}</h1>
              <p>{text.why}</p>
              <div className="desk-fields">
                <label>{text.name}
                  <input name="name" autoComplete="name" maxLength={60} value={caller.name} onChange={(event) => setCaller({ ...caller, name: event.target.value })} />
                </label>
                <label>{text.phone}
                  <input name="tel" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={caller.phone} onChange={(event) => setCaller({ ...caller, phone: event.target.value })} />
                </label>
                {invalid && <p className="desk-notice" role="alert">{text.problems.caller}</p>}
                <Button type="submit" size="lg" className="call-next" iconRight={<ArrowRight size={18} />}>{text.next}</Button>
              </div>
            </form>
          ) : (
            <>
            <div className="call-tabs" role="tablist" aria-label={text.helper}>
              {([["orb", text.orbTab, AudioLines], ["text", text.textTab, MessageSquare]] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`call-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls="call-panel"
                  tabIndex={tab === id ? 0 : -1}
                  onClick={() => setTab(id)}
                  onKeyDown={(event) => {
                    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
                    const next = id === "orb" ? "text" : "orb";
                    setTab(next);
                    document.getElementById(`call-tab-${next}`)?.focus();
                  }}
                >
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>
            <div className="call-stage" id="call-panel" role="tabpanel" aria-labelledby={`call-tab-${tab}`}>
              {tab === "text" ? (
                <>
                  {inCall && <p className="call-state" role="status">{text.states[voice.state] ?? text.states.listening}</p>}
                  <div className="call-lines" role="log" aria-label={text.textTab} ref={log} tabIndex={0}>
                    {!voice.transcript.length && <p className="call-example">{inCall ? text.textEmpty : text.hint}</p>}
                    {voice.transcript.map((line, index) => (
                      <div key={`${line.at}-${index}`} data-role={line.role}>
                        <span aria-hidden="true">{line.role === "user" ? <Mic size={14} /> : <Image src="/brand/fennvox-mark.png" unoptimized alt="" width={22} height={22} />}</span>
                        <p><strong>{line.role === "user" ? text.you : text.helper}</strong>{line.text}</p>
                      </div>
                    ))}
                  </div>
                  {voice.connected && (
                    <form className="call-type" onSubmit={(event) => {
                      event.preventDefault();
                      if (!message.trim()) return;
                      voice.text(message.trim());
                      setMessage("");
                    }}>
                      <input aria-label={text.type} placeholder={text.type} maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} />
                      <Button type="submit" aria-label={text.send} disabled={!message.trim()} icon={<Send size={17} />} />
                    </form>
                  )}
                </>
              ) : outcome === "sent" ? (
                <div className="call-result" role="status">
                  <FennMascot size={96} expression="success" />
                  <h1>{text.sent}</h1>
                  <p><code>{voice.ticket}</code> {text.sentHint}</p>
                </div>
              ) : (
                <>
                  <VoiceOrb state={phase} sampleLevel={sampleLevel} size={228} dots={520} light={light} accent={light ? "#c0651a" : undefined} label="" />
                  {inCall ? (
                    <>
                      <p className="call-state" role="status">{text.states[voice.state] ?? text.states.listening}</p>
                      {last && !draft && <p className="call-caption">{last.role === "user" ? `“${last.text}”` : last.text}</p>}
                    </>
                  ) : (
                    <div className="call-intro">
                      <h1>{text.title}</h1>
                      <p>{text.hint}</p>
                      <p className="call-example">{text.example}</p>
                    </div>
                  )}
                </>
              )}
              {inCall && draft && (
              <div className="call-draft">
                <span className="desk-tile" data-urgency={draft.reported_urgency}><Ticket size={18} /></span>
                <div><h2>{text.check}</h2><p><code>{draft.asset_id}</code> · {text.urgency[draft.reported_urgency] ?? draft.reported_urgency}</p></div>
                <p className="desk-issue">{draft.issue}</p>
                <Button
                  size="lg"
                  loading={sending}
                  icon={<Check size={18} />}
                  onClick={() => {
                    setConfirmed(draft.id);
                    voice.confirm();
                  }}
                >
                  {sending ? text.sending : text.yes}
                </Button>
              </div>
            )}
              {voice.ticket && (inCall || tab === "text") && <p className="call-sent" role="status"><Check size={18} strokeWidth={3} /> {text.sent}: {voice.ticket}</p>}
              {outcome === "not-sent" && !voice.problem && <p className="desk-notice" role="status">{text.notSent}</p>}
              {voice.problem && <p className="desk-notice" role="alert"><FennMascot size={34} expression="alert" />{text.problems[voice.problem]}</p>}
              {inCall ? (
                <Button size="lg" variant="destructive" className="call-button" icon={<PhoneOff size={22} />} onClick={voice.end}>{text.end}</Button>
              ) : (
                <Button size="lg" className="call-button" icon={<Phone size={22} />} onClick={start}>{outcome === "sent" ? text.again : text.start}</Button>
              )}
              {!inCall && (
                <p className="call-as">
                  {caller.name}, {caller.phone}
                  <button type="button" onClick={() => setIntroduced(false)}>{text.change}</button>
                </p>
              )}
              {!inCall && page?.phone && <a className="call-phone" href={`tel:${page.phone}`}><Phone size={15} /> {text.orCall} {page.phone}</a>}
            </div>
            </>
          )}
          {!inCall && languages.length > 1 && (
            <div className="call-language" role="group" aria-label="Language">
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
        </section>
      </main>
    </div>
  );
}
