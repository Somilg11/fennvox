"use client";
import { useEffect } from "react";
import { ErrorPanel, errorDigest } from "@/components/error-panel";

export default function WorkspaceError({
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
        title="The workspace stopped unexpectedly"
        text="Any active call was ended and the microphone released. Recorded turns are in Session history."
        digest={errorDigest(error)}
        onRetry={retry}
      />
    </main>
  );
}
