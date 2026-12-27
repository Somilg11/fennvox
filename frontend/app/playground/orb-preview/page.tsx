"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { DEVELOPER_MODE } from "@/lib/developer-mode";
import { VoiceOrb } from "@/components/ui/voice-orb";
import type { OrbState } from "@/lib/orb-geometry.mjs";

export default function OrbPreview() {
  if (!DEVELOPER_MODE) notFound();
  return <Preview />;
}
function Preview() {
  const [state, setState] = useState<OrbState>("idle");
  const [level, setLevel] = useState(0.45);
  return (
    <main className="orb-preview-page">
      <header>
        <Link href="/admin?view=playground">
          <ArrowLeft size={14} /> Back to playground
        </Link>
        <span>Component preview</span>
      </header>
      <section
        className="orb-preview-stage"
        aria-label="Particle voice orb preview"
      >
        <VoiceOrb
          state={state}
          level={level}
          size={320}
          dots={520}
          label={`${state[0].toUpperCase() + state.slice(1)} preview`}
          onStateChange={setState}
        />
        <label className="orb-preview-level">
          <span>
            Preview amplitude <output>{Math.round(level * 100)}%</output>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={level}
            onChange={(event) => setLevel(Number(event.target.value))}
            aria-label="Simulated amplitude for component preview"
          />
        </label>
        <p className="orb-preview-disclosure">
          Visual preview only. No microphone, provider calls, or analytics are
          recorded.
          <br />
          The live playground follows real session state and measured audio
          levels.
        </p>
      </section>
    </main>
  );
}
