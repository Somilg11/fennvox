"use client";
import { catchError, type ErrorInfo } from "next/error";
import { ErrorPanel } from "./error-panel";

/** Contains a crash to one workspace view: navigation and a live voice session survive. */
function ViewFallback({ name }: { name: string }, { reset }: ErrorInfo) {
  return (
    <ErrorPanel
      title={`${name} could not be displayed`}
      text="The rest of the workspace is still running and your saved records are unchanged. Try again, or choose another view."
      // Views load their own data in the browser, so there is nothing to refetch from the server.
      onRetry={reset}
      home={null}
    />
  );
}
export const ViewBoundary = catchError(ViewFallback);
