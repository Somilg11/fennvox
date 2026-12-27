"use client";
import { useEffect } from "react";
import { ErrorPanel, errorDigest } from "@/components/error-panel";

export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="error-page">
      <ErrorPanel
        title="This page hit a problem"
        text="Nothing was changed. Try again, or go back to the home page."
        digest={errorDigest(error)}
        onRetry={retry}
      />
    </main>
  );
}
