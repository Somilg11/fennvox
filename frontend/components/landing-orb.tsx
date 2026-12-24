"use client";
import { useEffect, useRef, useState } from "react";
import { VoiceOrb } from "@/components/ui/voice-orb";
import { ORB_STATES, type OrbState } from "@/lib/orb-geometry.mjs";
/** Decorative state cycle, independent of real sessions, audio and measurements. */
export function LandingOrb() {
  const [phase, setPhase] = useState<OrbState>("idle");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let visible = true;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    if (root.current) observer.observe(root.current);
    const timer = window.setInterval(() => {
      if (document.hidden || !visible || preference.matches) return;
      setPhase(
        (previous) =>
          ORB_STATES[(ORB_STATES.indexOf(previous) + 1) % ORB_STATES.length],
      );
    }, 5000);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, []);
  return (
    <div
      ref={root}
      className="planet-auto"
      aria-label="Decorative preview of the engine's four voice states"
    >
      <span className="planet-state-label" aria-hidden="true">
        <i />
        {phase[0].toUpperCase() + phase.slice(1)}
      </span>
      <div aria-hidden="true">
        <VoiceOrb
          state={phase}
          level={0.35}
          size={500}
          className="landing-planet-orb"
          label=""
        />
      </div>
    </div>
  );
}
