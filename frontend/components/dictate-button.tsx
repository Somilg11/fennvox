"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { api } from "@/lib/use-voice";
import { mediaProblem } from "@/lib/voice-connection.mjs";
import { CALL_TEXT } from "@/lib/call-text";
import { Button } from "./ui/affect-button";

// Dictate takes at most 30 seconds, and a recorder can stop a little late.
const LONGEST = 28;
const FORMATS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

/** Records a short note and hands over its text. The recording is not kept. */
export function DictateButton({ onText, onProblem }: { onText: (text: string) => void; onProblem: (problem: string | null) => void }) {
  const [phase, setPhase] = useState<"idle" | "recording" | "writing">("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);
  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop();
    };
  }, [stop]);
  useEffect(() => {
    if (phase !== "recording") return;
    const began = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - began) / 1000);
      setSeconds(passed);
      if (passed >= LONGEST) stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase, stop]);
  async function write(recording: Blob) {
    setPhase("writing");
    try {
      const { text } = await api<{ text: string }>("repair-note", { method: "POST", body: recording, timeout: 30000 });
      if (!gone.current) onText(text);
    } catch (reason) {
      if (!gone.current) onProblem(reason instanceof Error ? reason.message : "The note was not written.");
    } finally {
      if (!gone.current) setPhase("idle");
    }
  }
  async function start() {
    onProblem(null);
    setSeconds(0);
    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new DOMException("Insecure context", "SecurityError");
      const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } });
      stream = media;
      const release = () => media.getTracks().forEach((track) => track.stop());
      if (gone.current) return release();
      const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
      const next = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 48000 });
      const parts: Blob[] = [];
      next.ondataavailable = (event) => parts.push(event.data);
      next.onstop = () => {
        release();
        if (!gone.current) void write(new Blob(parts, { type: next.mimeType }));
      };
      recorder.current = next;
      next.start();
      setPhase("recording");
    } catch (reason) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!gone.current) onProblem(CALL_TEXT["en-IN"].problems[mediaProblem(reason)]);
    }
  }
  if (phase === "recording")
    return <Button size="sm" variant="secondary" className="desk-dictating" icon={<Square size={12} fill="currentColor" />} onClick={stop}>Stop, {LONGEST - seconds} s left</Button>;
  return <Button size="sm" variant="secondary" loading={phase === "writing"} icon={<Mic size={14} />} onClick={() => void start()}>{phase === "writing" ? "Writing…" : "Speak"}</Button>;
}
