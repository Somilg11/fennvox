"use client";

import { useCallback, useRef, type RefObject } from "react";
import { VoiceOrb as ParticleVoiceOrb } from "@/components/ui/voice-orb";
import { audioLevel, engineOrbState } from "@/lib/orb-geometry.mjs";
import {
  Headphones,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/affect-button";

export function VoiceOrb({
  input,
  output,
  active,
  state,
  onPress,
  disabled = false,
}: {
  input: RefObject<AnalyserNode | null>;
  output: RefObject<AnalyserNode | null>;
  active: boolean;
  state: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const samples = useRef(new Uint8Array(128));
  const phase = engineOrbState(state, active);
  const sampleLevel = useCallback(() => {
    const source = phase === "speaking" ? output.current : input.current;
    if (!active || !source) return 0;
    samples.current.fill(128);
    source.getByteTimeDomainData(samples.current);
    return audioLevel(samples.current);
  }, [phase, active, input, output]);
  const label =
    state === "connecting"
      ? "Connecting audio…"
      : disabled && !active
        ? "Voice setup needed"
        : active && phase === "idle"
          ? "Ready to retry"
          : undefined;
  return (
    <ParticleVoiceOrb
      state={phase}
      sampleLevel={sampleLevel}
      size={228}
      dots={520}
      label={label}
      onPress={onPress}
      disabled={disabled}
    />
  );
}

export function VoiceCapture({
  connected,
  muted,
  state,
  ready = true,
  microphoneEnabled = true,
  onStart,
  onEnd,
  onMute,
}: {
  connected: boolean;
  muted: boolean;
  state: string;
  ready?: boolean;
  microphoneEnabled?: boolean;
  onStart: () => void;
  onEnd: () => void;
  onMute: () => void;
}) {
  return (
    <div className="voice-capture">
      <div className="capture-controls">
        <Button
          className="capture-mute"
          variant="secondary"
          size="md"
          icon={muted ? <MicOff size={18} /> : <Mic size={18} />}
          aria-label={muted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={muted}
          disabled={!connected || !microphoneEnabled}
          onClick={onMute}
        />
        <Button
          className="capture-start"
          variant={connected ? "destructive" : "primary"}
          disabled={!connected && !ready}
          loading={state === "connecting"}
          icon={connected ? <PhoneOff size={17} /> : <Phone size={17} />}
          onClick={connected ? onEnd : onStart}
        >
          {state === "connecting"
            ? "Connecting…"
            : connected
              ? "End call"
              : !ready
                ? "Voice setup needed"
                : "Start a conversation"}
        </Button>
      </div>
      <div className="capture-notes">
        <span>
          <ShieldCheck size={13} /> Permission before capture
        </span>
        <span>
          <Headphones size={13} /> Best with headphones
        </span>
      </div>
    </div>
  );
}
