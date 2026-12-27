"use client";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { FennMascot, type MascotExpression } from "./ui/fenn-mascot";

/** One recovery surface for route errors, view errors and missing pages. */
export function ErrorPanel({
  title,
  text,
  digest,
  onRetry,
  expression = "alert",
  home = "/",
  homeLabel = "Back to home",
}: {
  title: string;
  text: string;
  digest?: string;
  onRetry?: () => void;
  expression?: MascotExpression;
  home?: string | null;
  homeLabel?: string;
}) {
  return (
    <section className="error-panel" role={onRetry ? "alert" : undefined}>
      <FennMascot size={84} expression={expression} />
      <h1>{title}</h1>
      <p>{text}</p>
      {digest && <code>Reference {digest}</code>}
      <div>
        {onRetry && (
          <button type="button" onClick={onRetry}>
            <RefreshCw size={15} /> Try again
          </button>
        )}
        {home && (
          <Link href={home}>
            <ArrowLeft size={15} /> {homeLabel}
          </Link>
        )}
      </div>
    </section>
  );
}
/** Client code can throw anything, so narrow before reading the server log reference. */
export const errorDigest = (error: unknown) =>
  error instanceof Error && "digest" in error
    ? String(error.digest)
    : undefined;
