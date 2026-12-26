"use client";
import { Database, RefreshCw } from "lucide-react";
import { FennMascot } from "./ui/fenn-mascot";
import { Button } from "@/components/ui/affect-button";
export function RemoteState({
  title,
  error,
  onRetry,
}: {
  title: string;
  error?: string | null;
  onRetry: () => void;
}) {
  return (
    <div className="operations-view remote-state" aria-busy={!error}>
      <div className="operations-toolbar">
        <span>
          <Database size={14} />
          {title}
        </span>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw size={13} />}
          onClick={onRetry}
        >
          Retry connection
        </Button>
      </div>
      {error ? (
        <div className="operations-error remote-error" role="alert">
          <FennMascot size={54} expression={/offline|connect|network/i.test(error)?"offline":"alert"}/>
          <div>
            <strong>Records unavailable</strong>
            <p>{error}</p>
            <small>Your saved records and policy have not been changed.</small>
          </div>
        </div>
      ) : (
        <p className="remote-loading-label mascot-inline-notice" role="status"><FennMascot size={42} expression="loading"/> Loading local records…</p>
      )}
      <div className="operations-split remote-skeleton" aria-hidden="true">
        <div>
          <section className="operation-surface remote-hero">
            <i />
            <i />
            <div className="remote-chart" />
            <div className="remote-stat-row">
              {[0, 1, 2, 3].map((index) => (
                <span key={index} />
              ))}
            </div>
          </section>
          <section className="operation-surface remote-rows">
            {[0, 1, 2, 3].map((index) => (
              <i key={index} />
            ))}
          </section>
        </div>
        <aside className="operation-surface remote-detail">
          <i />
          <i />
          <i />
          <div />
          {[0, 1, 2, 3].map((index) => (
            <i key={index} />
          ))}
        </aside>
      </div>
    </div>
  );
}
