"use client";
import { useEffect } from "react";

/** Replaces the root layout, so it cannot rely on the application's stylesheets. */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          boxSizing: "border-box",
          background: "#101010",
          color: "#ededed",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Something went wrong | Fennvox</title>
        <main role="alert" style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 24 }}>Fennvox could not load</h1>
          <p style={{ color: "#a9a9a9", lineHeight: 1.6 }}>
            Your saved records are unchanged. Try again, or reload the page.
          </p>
          <button
            type="button"
            onClick={retry}
            style={{
              minHeight: 44,
              padding: "0 20px",
              border: 0,
              borderRadius: 8,
              background: "#efefef",
              color: "#121212",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
