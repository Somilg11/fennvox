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
export const duration = (ms: number) =>
  ms >= 3600000
    ? `${(ms / 3600000).toFixed(1)} h`
    : ms >= 60000
      ? `${(ms / 60000).toFixed(1)} m`
      : `${(ms / 1000).toFixed(1)} s`;
