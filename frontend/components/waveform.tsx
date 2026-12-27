"use client";
import { useEffect, useRef, type RefObject } from "react";
export function Waveform({
  input,
  output,
  active,
}: {
  input: RefObject<AnalyserNode | null>;
  output: RefObject<AnalyserNode | null>;
  active: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame: number;
    const draw = () => {
      const element = canvas.current;
      if (!element) return;
      const ctx = element.getContext("2d");
      if (!ctx) return;
      const width = element.clientWidth,
        height = element.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (element.width !== width * dpr || element.height !== height * dpr) {
        element.width = width * dpr;
        element.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const a = new Uint8Array(128),
        b = new Uint8Array(128);
      input.current?.getByteFrequencyData(a);
      output.current?.getByteFrequencyData(b);
      const count = Math.min(80, Math.floor(width / 8));
      for (let i = 0; i < count; i++) {
        const bin = Math.floor((i / count) * 90);
        const amplitude = active ? Math.max(a[bin], b[bin]) / 255 : 0;
        const barHeight = 3 + amplitude * Math.max(0, Math.min(120, height - 7));
        ctx.fillStyle =
          amplitude > 0.04
            ? `rgba(251, 160, 66, ${0.4 + amplitude * 0.6})`
            : "#3d3329";
        ctx.beginPath();
        ctx.roundRect(
          width / 2 + (i - count / 2) * 8,
          (height - barHeight) / 2,
          3,
          barHeight,
          2,
        );
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [input, output, active]);
  return (
    <canvas
      ref={canvas}
      className="h-36 w-full"
      aria-label="Live microphone and playback frequency levels"
      role="img"
    />
  );
}
