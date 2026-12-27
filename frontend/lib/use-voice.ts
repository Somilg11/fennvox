"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  acceptResponse,
  pcmPacket,
  clearScheduledPlayback,
} from "./ordering.mjs";
export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
import { selectedLanguage, voiceSocketUrl } from "./voice-language.mjs";
import { connectionCloseMessage, mediaErrorMessage } from "./voice-connection.mjs";
import { createApiClient, type ApiOptions } from "./api-client.mjs";
const getLocal = createApiClient(API);
export type Transcript = {
  role: string;
  text: string;
  at: string;
  response_id?: number;
};
export type Draft = {
  id: string;
  asset_id: string;
  issue: string;
  reported_urgency: string;
};
export type ToolEvent = {
  call_id?: string;
  name: string;
  status: string;
  arguments?: Record<string, unknown>;
  result?: Record<string, unknown>;
};
export type Health = {
  ready: boolean;
  models_ready: boolean;
  provider_ready: boolean;
  model_error: string | null;
  provider: string;
  model: string;
  silence_ms: number;
  language?: string;
  languages?: string[];
  speech_backend?: "sarvam" | "local";
  stt_model?: string;
  tts_model?: string;
};
export async function api<T>(path: string, options?: ApiOptions): Promise<T> {
  return getLocal(path, options) as Promise<T>;
}
export function useVoice() {
  const [inputMode, setInputMode] = useState<"voice" | "text">("voice");
  const [connectionStage, setConnectionStage] = useState("idle");
  const attempt = useRef(0);
  const [language, setLanguage] = useState<string | null>(null);
  const [agentAssetId, setAgentAssetId] = useState("warehouse");
  const [turnMetrics, setTurnMetrics] = useState<{ stt_ms?: number; llm_ms?: number; tts_ms?: number; outcome?: string } | null>(null);
  const [state, setState] = useState("idle");
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState<Transcript[]>([]);
  const [tools, setTools] = useState<ToolEvent[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latency, setLatency] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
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
    setConnectionStage("idle");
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
  const start = useCallback(async (mode: "voice" | "text" = "voice") => {
    if (starting.current || socket.current) return;
    starting.current = true;
    const generation = ++attempt.current;
    const active = () => generation === attempt.current;
    let stage = "readiness";
    setInputMode(mode);
    setConnectionStage(stage);
    setError(null);
    setState("connecting");
    setTranscript([]);
    setTools([]);
    setDraft(null);
    setTicket(null);
    setLatency(null);
    setTurnMetrics(null);
    epoch.current = 0;
    lastEvent.current = 0;
    startedEpoch.current = -1;
    try {
      const health = await api<Health>("health");
      if (!active()) return;
      if (!health.ready)
        throw new Error(
          health.model_error ||
            (health.speech_backend === "sarvam" ? "Add SARVAM_API_KEY on the server, then restart the backend." : "Add a provider API key and download local models before calling."),
        );
      const requestedLanguage = selectedLanguage(health, language);
      // Text mode still uses actual browser playback, but never requests a microphone.
      stage = "audio playback setup";
      setConnectionStage(stage);
      const audio = new AudioContext();
      context.current = audio;
      await audio.resume();
      if (!active()) return;
      const output = audio.createAnalyser();
      output.fftSize = 256;
      output.connect(audio.destination);
      outputAnalyser.current = output;
      let processor: AudioWorkletNode | null = null;
      if (mode === "voice") {
        stage = "microphone permission";
        setConnectionStage(stage);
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
            setError("The microphone was disconnected. Reconnect it and start a new session.");
          };
        });
        stage = "microphone worklet setup";
        setConnectionStage(stage);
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
      stage = "WebSocket handshake";
      setConnectionStage(stage);
      const ws = new WebSocket(voiceSocketUrl(window.location.origin, requestedLanguage, process.env.NEXT_PUBLIC_API_URL, agentAssetId));
      socket.current = ws;
      let sequence = 0;
      let ready = false;
      const connectTimeout = setTimeout(() => {
        if (!ready) {
          setError("WebSocket readiness timed out after 10 seconds. Check the backend listener and browser network permissions.");
          ws.close();
        }
      }, 10000);
      if (processor) processor.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
        if (!ready || ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > 32768) {
          setError("Audio connection overloaded. Start a new call.");
          end();
          return;
        }
        ws.send(pcmPacket(data, sequence++));
      };
      ws.onmessage = (event) => {
        let message;
        try { message = JSON.parse(event.data); }
        catch { setError("Backend sent an invalid WebSocket message."); ws.close(1002, "Invalid JSON"); return; }
        if (message.event_seq && message.event_seq <= lastEvent.current) return;
        if (message.event_seq) lastEvent.current = message.event_seq;
        if (message.type === "ready") {
          ready = true;
          stage = "active session";
          setConnectionStage(stage);
          clearTimeout(connectTimeout);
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
            const existing = message.call_id
              ? previous.findIndex((tool) => tool.call_id === message.call_id)
              : -1;
            if (existing >= 0)
              return previous.map((tool, index) =>
                index === existing ? { ...tool, ...message } : tool,
              );
            return [...previous.slice(-29), message];
          });
        if (message.type === "draft") {
          setDraft(message.draft);
          setTicket(null);
        }
        if (message.type === "ticket") setTicket(message.ticket.id);
        if (message.type === "error") setError(message.message);
        if (message.type === "turn_metrics") setTurnMetrics(message);
        if (message.type === "latency") setLatency(message.milliseconds);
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
      ws.onerror = () =>
        setError(
          "WebSocket handshake failed. Check the backend listener, exact Origin/cookie and browser network permissions. Details will include the close code.",
        );
      ws.onclose = (event) => {
        clearTimeout(connectTimeout);
        if (socket.current === ws) {
          socket.current = null;
          cleanup();
          if (event.code !== 1000)
            setError((previous) => previous?.includes("timed out") ? previous : connectionCloseMessage(event, stage));
        }
      };
    } catch (e) {
      if (!active()) return;
      setError(mediaErrorMessage(e, stage));
      socket.current?.close();
      socket.current = null;
      cleanup();
    } finally {
      if (active()) starting.current = false;
    }
  }, [send, clearPlayback, cleanup, end, language, agentAssetId]);
  const toggleMute = useCallback(() => {
    const enabled = !muted;
    stream.current?.getAudioTracks().forEach((track) => {
      track.enabled = !enabled;
    });
    setMuted(enabled);
  }, [muted]);
  return {
    state,
    inputMode,
    connectionStage,
    language,
    agentAssetId,
    setAgentAsset: (id: string) => {
      if (!connected && !starting.current && id !== agentAssetId) {
        setAgentAssetId(id);
        // The previous conversation remains in saved history, never in another context.
        setTranscript([]); setTools([]); setDraft(null); setTicket(null);
        setSessionId(null); setLatency(null); setTurnMetrics(null); setError(null);
      }
    },
    setLanguage: (value: string) => { if (!connected && !starting.current) setLanguage(value); },
    turnMetrics,
    connected,
    muted,
    transcript,
    tools,
    draft,
    ticket,
    error,
    latency,
    sessionId,
    start: () => start("voice"),
    startText: () => start("text"),
    end,
    toggleMute,
    analyser,
    outputAnalyser,
    text: (text: string) => send({ type: "text", text }),
    confirm: () => draft && send({ type: "confirm", draft_id: draft.id }),
  };
}
