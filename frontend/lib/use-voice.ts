"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  acceptResponse,
  pcmPacket,
  clearScheduledPlayback,
} from "./ordering.mjs";
import { selectedLanguage, voiceSocketUrl } from "./voice-language.mjs";
import { callProblem, mediaProblem, type CallProblem } from "./voice-connection.mjs";
import { createApiClient, type ApiOptions } from "./api-client.mjs";
const request = createApiClient();
export type Transcript = {
  role: string;
  text: string;
  at: string;
  response_id?: number;
};
export type Caller = { name: string; phone: string };
/** Only the developer playground uses these; a worker call has neither. */
export type SessionOptions = { typed?: boolean };
export type ToolEvent = {
  call_id?: string;
  name: string;
  status: string;
  arguments?: Record<string, unknown>;
  result?: Record<string, unknown>;
};
export type Draft = {
  id: string;
  asset_id: string;
  issue: string;
  reported_urgency: string;
};
export type Health = {
  ready: boolean;
  busy: boolean;
  language?: string;
  languages?: string[];
  speech_backend?: "sarvam" | "local";
};
/** What the engine reports about itself in developer mode. */
export type EngineHealth = Health & {
  models_ready: boolean;
  provider_ready: boolean;
  model_error: string | null;
  provider: string;
  model: string;
  silence_ms: number;
  stt_model?: string;
  tts_model?: string;
};
export async function api<T>(path: string, options?: ApiOptions): Promise<T> {
  return request(path, options) as Promise<T>;
}
/** Two rising notes at once, so a caller knows the line is open before the greeting arrives. */
function connectedSound(audio: AudioContext, output: AudioNode) {
  navigator.vibrate?.(60);
  [660, 880].forEach((pitch, index) => {
    const at = audio.currentTime + 0.02 + index * 0.13;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.18, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    note.connect(volume).connect(output);
    note.start(at);
    note.stop(at + 0.18);
  });
}
export function useVoice() {
  const attempt = useRef(0);
  const [language, setLanguage] = useState<string | null>(null);
  const [state, setState] = useState("idle");
  const [connected, setConnected] = useState(false);
  const [transcript, setTranscript] = useState<Transcript[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [problem, setProblem] = useState<CallProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState(false);
  const [muted, setMuted] = useState(false);
  const [tools, setTools] = useState<ToolEvent[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turnMetrics, setTurnMetrics] = useState<{ stt_ms?: number; llm_ms?: number; tts_ms?: number; outcome?: string } | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const context = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const outputAnalyser = useRef<AnalyserNode | null>(null);
  const worklet = useRef<AudioWorkletNode | null>(null);
  const sources = useRef(new Set<AudioBufferSourceNode>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const nextTime = useRef(0);
  const epoch = useRef(0);
  const lastEvent = useRef(0);
  const startedEpoch = useRef(-1);
  const starting = useRef(false);
  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const send = useCallback((data: object) => {
    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify(data));
  }, []);
  const clearPlayback = useCallback(() => {
    clearScheduledPlayback(sources.current, timers.current);
    nextTime.current = 0;
  }, []);
  /** Clears what the last session left on screen; its record stays in the history. */
  const reset = useCallback(() => {
    setProblem(null);
    setError(null);
    setTranscript([]);
    setTools([]);
    setDraft(null);
    setTicket(null);
    setLatency(null);
    setSessionId(null);
    setTurnMetrics(null);
  }, []);
  const cleanup = useCallback(() => {
    if (heartbeat.current) clearInterval(heartbeat.current);
    heartbeat.current = null;
    clearPlayback();
    worklet.current?.disconnect();
    worklet.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void context.current?.close();
    context.current = null;
    analyser.current = outputAnalyser.current = null;
    setConnected(false);
    setMuted(false);
    setState("idle");
  }, [clearPlayback]);
  const end = useCallback(() => {
    attempt.current += 1;
    starting.current = false;
    send({ type: "end" });
    socket.current?.close();
    socket.current = null;
    cleanup();
  }, [send, cleanup]);
  useEffect(
    () => () => {
      attempt.current += 1;
      socket.current?.close();
      cleanup();
    },
    [cleanup],
  );
  const start = useCallback(async (company: string, caller: Caller, options: SessionOptions = {}) => {
    if (starting.current || socket.current) return;
    starting.current = true;
    const generation = ++attempt.current;
    const active = () => generation === attempt.current;
    reset();
    setTyped(Boolean(options.typed));
    setState("connecting");
    epoch.current = 0;
    lastEvent.current = 0;
    startedEpoch.current = -1;
    try {
      const health = await api<Health>("health");
      if (!active()) return;
      if (!health.ready || health.busy) {
        setProblem(health.ready ? "busy" : "not_ready");
        cleanup();
        return;
      }
      const requestedLanguage = selectedLanguage(health, language);
      const audio = new AudioContext();
      context.current = audio;
      await audio.resume();
      if (!active()) return;
      const output = audio.createAnalyser();
      output.fftSize = 256;
      output.connect(audio.destination);
      outputAnalyser.current = output;
      let processor: AudioWorkletNode | null = null;
      // A typed session still plays the replies, but never asks for a microphone.
      if (!options.typed) {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new DOMException("Insecure context", "SecurityError");
        const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (!active()) { media.getTracks().forEach((track) => track.stop()); return; }
        stream.current = media;
        // Unplugging a headset or revoking permission ends the track without any other signal.
        media.getAudioTracks().forEach((track) => {
          track.onended = () => {
            if (!active()) return;
            end();
            setProblem("mic_missing");
          };
        });
        await audio.audioWorklet.addModule("/pcm-worklet.js");
        if (!active()) return;
        const microphone = audio.createMediaStreamSource(media);
        const meter = audio.createAnalyser();
        meter.fftSize = 256;
        analyser.current = meter;
        microphone.connect(meter);
        processor = new AudioWorkletNode(audio, "fennvox-pcm");
        worklet.current = processor;
        microphone.connect(processor);
        const silent = audio.createGain();
        silent.gain.value = 0;
        processor.connect(silent);
        silent.connect(audio.destination);
      }
      const ws = new WebSocket(voiceSocketUrl(window.location.origin, requestedLanguage, company));
      socket.current = ws;
      // Sent as a message, not in the address, so it never reaches a server log.
      ws.onopen = () => ws.send(JSON.stringify({ type: "hello", ...caller }));
      let sequence = 0;
      let ready = false;
      const connectTimeout = setTimeout(() => {
        if (!ready) {
          setProblem("dropped");
          ws.close();
        }
      }, 10000);
      if (processor) processor.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
        if (!ready || ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > 32768) {
          end();
          setProblem("dropped");
          return;
        }
        ws.send(pcmPacket(data, sequence++));
      };
      ws.onmessage = (event) => {
        let message;
        try { message = JSON.parse(event.data); }
        catch { ws.close(1002, "Invalid JSON"); return; }
        if (message.event_seq && message.event_seq <= lastEvent.current) return;
        if (message.event_seq) lastEvent.current = message.event_seq;
        if (message.type === "ready") {
          ready = true;
          clearTimeout(connectTimeout);
          connectedSound(audio, output);
          heartbeat.current = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" })); }, 10000);
          setConnected(true);
          setSessionId(message.session_id);
        }
        if (message.type === "clear") {
          epoch.current = message.response_id;
          const hadAudio = sources.current.size > 0;
          clearPlayback();
          send({
            type: "playback_stopped",
            response_id: epoch.current,
            had_audio: hadAudio,
          });
        }
        if (message.type === "state") setState(message.state);
        if (message.type === "transcript")
          setTranscript((previous) => [
            ...previous.slice(-99),
            {
              role: message.role,
              text: message.text,
              response_id: message.response_id,
              at: new Date().toISOString(),
            },
          ]);
        if (message.type === "tool")
          setTools((previous) => {
            const known = message.call_id && previous.some((tool) => tool.call_id === message.call_id);
            return known
              ? previous.map((tool) => (tool.call_id === message.call_id ? { ...tool, ...message } : tool))
              : [...previous.slice(-29), message];
          });
        if (message.type === "turn_metrics") setTurnMetrics(message);
        if (message.type === "latency") setLatency(message.milliseconds);
        if (message.type === "draft") {
          setDraft(message.draft);
          setTicket(null);
        }
        if (message.type === "ticket") setTicket(message.ticket.id);
        if (message.type === "transcript" && message.role === "user") {
          setProblem(null);
          setError(null);
        }
        if (message.type === "error") {
          setProblem(callProblem(message.code));
          setError(message.message);
        }
        if (
          message.type === "audio" &&
          acceptResponse(epoch.current, message.response_id)
        ) {
          const bytes = Uint8Array.from(atob(message.pcm), (char) =>
            char.charCodeAt(0),
          );
          const view = new DataView(bytes.buffer);
          const buffer = audio.createBuffer(
            1,
            bytes.length / 2,
            message.sample_rate,
          );
          const samples = buffer.getChannelData(0);
          for (let i = 0; i < samples.length; i++)
            samples[i] = view.getInt16(i * 2, true) / 32768;
          const source = audio.createBufferSource();
          source.buffer = buffer;
          source.connect(output);
          const when = Math.max(audio.currentTime + 0.02, nextTime.current);
          nextTime.current = when + buffer.duration;
          sources.current.add(source);
          const rid = message.response_id;
          if (startedEpoch.current !== rid) {
            startedEpoch.current = rid;
            const timer = setTimeout(
              () => {
                timers.current.delete(timer);
                if (acceptResponse(epoch.current, rid))
                  send({ type: "playback_started", response_id: rid });
              },
              Math.max(0, when - audio.currentTime) * 1000,
            );
            timers.current.add(timer);
          }
          source.onended = () => {
            sources.current.delete(source);
            if (acceptResponse(epoch.current, rid))
              send({
                type: "played",
                chunk_id: message.chunk_id,
                response_id: rid,
              });
          };
          source.start(when);
        }
      };
      ws.onclose = (event) => {
        clearTimeout(connectTimeout);
        if (socket.current === ws) {
          socket.current = null;
          cleanup();
          // An explanation the server already sent is more useful than "dropped".
          if (event.code !== 1000) setProblem((previous) => previous ?? "dropped");
        }
      };
    } catch (e) {
      if (!active()) return;
      setProblem(mediaProblem(e));
      socket.current?.close();
      socket.current = null;
      cleanup();
    } finally {
      if (active()) starting.current = false;
    }
  }, [send, clearPlayback, cleanup, reset, end, language]);
  const toggleMute = useCallback(() => {
    stream.current?.getAudioTracks().forEach((track) => {
      track.enabled = muted;
    });
    setMuted(!muted);
  }, [muted]);
  return {
    state,
    language,
    setLanguage,
    connected,
    transcript,
    draft,
    ticket,
    problem,
    error,
    tools,
    latency,
    sessionId,
    turnMetrics,
    typed,
    muted,
    toggleMute,
    reset,
    text: (text: string) => send({ type: "text", text }),
    start,
    end,
    analyser,
    outputAnalyser,
    confirm: () => draft && send({ type: "confirm", draft_id: draft.id }),
  };
}
