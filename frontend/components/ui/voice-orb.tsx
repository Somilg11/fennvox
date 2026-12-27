"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import "./voice-orb.css";
import {
  ORB_STATES,
  particlePosition,
  sphereParticles,
  type OrbState,
} from "@/lib/orb-geometry.mjs";

export type VoiceOrbProps = {
  state?: OrbState;
  level?: number;
  sampleLevel?: () => number;
  size?: number;
  dots?: number;
  accent?: string;
  /** Dark dots, for a light page. */
  light?: boolean;
  label?: string;
  onPress?: () => void;
  onStateChange?: (state: OrbState) => void;
  disabled?: boolean;
  className?: string;
};
const LABELS = {
  idle: "Tap to speak",
  listening: "Listening to you",
  thinking: "Thinking",
  speaking: "Speaking",
};

// Original particle renderer based on the public affectUI Voice Orb behavior reference.
export function VoiceOrb({
  state = "idle",
  level = 0,
  sampleLevel,
  size = 228,
  dots = 520,
  accent = "#f1b169",
  light = false,
  label,
  onPress,
  onStateChange,
  disabled = false,
  className = "",
}: VoiceOrbProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0, active: false });
  const current = useRef({ state, level, sampleLevel });
  const repaint = useRef<(() => void) | null>(null);
  useEffect(() => {
    current.current = { state, level, sampleLevel };
    repaint.current?.();
  }, [state, level, sampleLevel]);

  useEffect(() => {
    const element = canvas.current,
      host = root.current;
    if (!element || !host) return;
    const context = element.getContext("2d");
    if (!context) return;
    const particles = sphereParticles(dots);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const weights: Record<OrbState, number> = {
      idle: 0,
      listening: 0,
      thinking: 0,
      speaking: 0,
    };
    weights[current.current.state] = 1;
    let frame = 0,
      previous = 0,
      lastDraw = 0,
      elapsed = 0,
      smooth = 0,
      visible = true;
    const rgb = /^#[\da-f]{6}$/i.test(accent)
      ? [1, 3, 5].map((index) => parseInt(accent.slice(index, index + 2), 16))
      : [241, 177, 105];
    function render(timestamp: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      const reduced = motion.matches;
      if (!reduced && timestamp - lastDraw < 32) {
        frame = requestAnimationFrame(render);
        return;
      }
      const dt = previous
        ? Math.min(0.06, (timestamp - previous) / 1000)
        : 0.032;
      previous = timestamp;
      lastDraw = timestamp;
      if (!reduced) elapsed += dt;
      const {
        state: phase,
        sampleLevel: sample,
        level: volume,
      } = current.current;
      const raw =
        phase === "listening" || phase === "speaking"
          ? (sample?.() ?? volume)
          : 0;
      const value = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
      smooth += (value - smooth) * (value > smooth ? 0.35 : 0.12);
      const blend = reduced ? 1 : 1 - Math.exp(-dt * 7);
      for (const phaseName of ORB_STATES)
        weights[phaseName] +=
          ((phaseName === phase ? 1 : 0) - weights[phaseName]) * blend;
      const bounds = element!.getBoundingClientRect();
      const edge = bounds.width || size,
        ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixels = Math.round(edge * ratio);
      if (element!.width !== pixels || element!.height !== pixels)
        element!.width = element!.height = pixels;
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      context!.clearRect(0, 0, edge, edge);
      const radius = edge * 0.365,
        center = edge / 2;
      const projected = particles
        .map((particle) => {
          let x = 0,
            y = 0,
            z = 0;
          for (const phaseName of ORB_STATES) {
            if (weights[phaseName] < 0.001) continue;
            const point = particlePosition(
              particle,
              phaseName,
              elapsed,
              smooth,
              reduced,
            );
            x += point.x * weights[phaseName];
            y += point.y * weights[phaseName];
            z += point.z * weights[phaseName];
          }
          const depth = (z + 1.2) / 2.4,
            perspective = 3.5 / (3.5 - z * 0.32);
          let px = center + x * radius * perspective,
            py = center + y * radius * perspective;
          if (pointer.current.active && !reduced && z > -0.2) {
            const dx = px - pointer.current.x,
              dy = py - pointer.current.y,
              distance = Math.hypot(dx, dy);
            if (distance > 1 && distance < 32) {
              const push = (1 - distance / 32) * 8;
              px += (dx / distance) * push;
              py += (dy / distance) * push;
            }
          }
          return { px, py, z, depth, index: particle.index };
        })
        .sort((a, b) => a.z - b.z);
      for (const point of projected) {
        const traveling = (Math.sin(point.index * 0.19 - elapsed * 3) + 1) / 2;
        const colorWeight =
          weights.thinking * traveling * 0.72 +
          (weights.listening + weights.speaking) * smooth * 0.8;
        const resting = light ? 130 - point.depth * 95 : 155 + point.depth * 66;
        const color = rgb.map((channel) =>
          Math.round(resting * (1 - colorWeight) + channel * colorWeight),
        );
        context!.fillStyle = `rgba(${color.join(",")},${0.18 + point.depth * 0.7})`;
        const dot = (0.62 + point.depth * 0.83) * (edge / 228);
        context!.beginPath();
        context!.arc(point.px, point.py, dot, 0, Math.PI * 2);
        context!.fill();
      }
      if (!reduced) frame = requestAnimationFrame(render);
    }
    function requestRender() {
      if (!visible || document.hidden) return;
      if (motion.matches && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      if (!frame) frame = requestAnimationFrame(render);
    }
    function visibility() {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        previous = 0;
      } else requestRender();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) requestRender();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
        previous = 0;
      }
    });
    observer.observe(host);
    const resize = new ResizeObserver(requestRender);
    resize.observe(host);
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", requestRender);
    repaint.current = requestRender;
    requestRender();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", requestRender);
      repaint.current = null;
    };
  }, [size, dots, accent, light]);

  const caption = label || LABELS[state];
  const drawing = <canvas ref={canvas} aria-hidden="true" />;
  return (
    <div
      ref={root}
      className={`particle-voice-orb ${className}`}
      data-state={state}
      style={{ "--orb-size": `${size}px` } as CSSProperties}
    >
      <div
        className="particle-orb-surface"
        onPointerMove={(event) => {
          if (event.pointerType === "touch") return;
          const box = event.currentTarget.getBoundingClientRect();
          pointer.current = {
            x: event.clientX - box.left,
            y: event.clientY - box.top,
            active: true,
          };
        }}
        onPointerLeave={() => {
          pointer.current.active = false;
        }}
      >
        {onPress ? (
          <button
            type="button"
            className="particle-orb-button"
            onClick={onPress}
            disabled={disabled}
            aria-label={`${disabled ? caption : state === "idle" ? "Start voice call" : "End voice call"}. ${state}`}
          >
            {drawing}
          </button>
        ) : (
          <div
            className="particle-orb-image"
            role="img"
            aria-label={`Voice orb: ${state}`}
          >
            {drawing}
          </div>
        )}
      </div>
      <p className="particle-orb-caption" role="status" aria-live="polite">
        {caption}
      </p>
      <ol
        className="orb-state-strip"
        data-interactive={onStateChange ? "true" : undefined}
        aria-label={
          onStateChange
            ? "Preview voice orb states"
            : "Voice conversation states"
        }
      >
        {ORB_STATES.map((phase) => (
          <li
            key={phase}
            aria-current={phase === state ? "step" : undefined}
            data-active={phase === state ? "true" : undefined}
          >
            {onStateChange ? (
              <button
                type="button"
                aria-pressed={phase === state}
                onClick={() => onStateChange(phase)}
              >
                {phase[0].toUpperCase() + phase.slice(1)}
              </button>
            ) : (
              phase[0].toUpperCase() + phase.slice(1)
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
