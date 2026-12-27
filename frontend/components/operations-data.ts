"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/use-voice";
export type Rule = {
  name: string;
  label: string;
  category: string;
  description: string;
  confirmation: boolean;
  enabled: boolean;
  updated: string;
};
export type Permissions = {
  rules: Rule[];
  confirmation_required: boolean;
  scope: string;
  audit: {
    id: number;
    at: string;
    changes: Record<string, { before: boolean; after: boolean }>;
  }[];
};
export type Units = {
  turns: number;
  sessions: number;
  input_tokens: number;
  output_tokens: number;
  unreported_turns: number;
  audio_input_seconds: number;
  audio_output_seconds: number;
  stt_ms: number;
  llm_ms: number;
  tts_ms: number;
  tool_ms: number;
};
export type Daily = {
  day: string;
  input_tokens: number;
  output_tokens: number;
  provider?: string;
  model?: string;
  source?: string;
};
export type Usage = {
  days: string[];
  period_days: number;
  totals: Units;
  providers: (Units & { provider: string; model: string })[];
  sources: (Units & { source: string })[];
  daily: Daily[];
  daily_by_model: Daily[];
  daily_by_source: Daily[];
  records: {
    id: string;
    session_id: string;
    at: string;
    provider: string;
    model: string;
    source: string;
    outcome: string;
    usage_complete: boolean;
    input_tokens: number | null;
    output_tokens: number | null;
    audio_input_seconds: number;
    audio_output_seconds: number;
  }[];
  outcomes: { outcome: string; count: number }[];
  coverage_started_at: string;
  measurement_notes: string[];
};
export function useRemote<T>(path: string, every = 15000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    api<T>(path)
      .then((value) => {
        if (active) {
          setData(value);
          setError(null);
        }
      })
      .catch((error: unknown) => {
        if (active)
          setError(
            error instanceof Error
              ? error.message
              : "Could not load local records.",
          );
      });
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      api<T>(path)
        .then((value) => {
          if (active) {
            setData(value);
            setError(null);
          }
        })
        .catch((error: unknown) => {
          if (active)
            setError(
              error instanceof Error
                ? error.message
                : "Could not refresh local records.",
            );
        });
    }, every);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, every, revision]);
  return {
    data,
    error,
    replace: setData,
    reload: () => setRevision((value) => value + 1),
  };
}
export function exportJson(value: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const number = (value: number) =>
  new Intl.NumberFormat("en", {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
export const duration = (ms: number) =>
  ms >= 3600000
    ? `${(ms / 3600000).toFixed(1)} h`
    : ms >= 60000
      ? `${(ms / 60000).toFixed(1)} m`
      : `${(ms / 1000).toFixed(1)} s`;
