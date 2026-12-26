"use client";
import { Select } from "@/components/ui/select";
import { FennMascot } from "./ui/fenn-mascot";
import { RemoteState } from "./remote-state";
import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  ChevronRight,
  Database,
  Info,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/affect-button";
import { Badge } from "@/components/ui/badge";
import {
  duration,
  exportJson,
  number,
  useRemote,
  type Usage,
} from "./operations-data";
export function UsageDashboard({ previewData }: { previewData?: Usage } = {}) {
  const [days, setDays] = useState(30);
  return previewData ? (
    <UsageContent
      data={previewData}
      preview
      days={days}
      setDays={setDays}
      error={null}
      reload={() => {}}
    />
  ) : (
    <LiveUsage days={days} setDays={setDays} />
  );
}
function LiveUsage({
  days,
  setDays,
}: {
  days: number;
  setDays: (days: number) => void;
}) {
  const remote = useRemote<Usage>(`usage?days=${days}`);
  return <UsageContent {...remote} days={days} setDays={setDays} />;
}
function UsageContent({
  data,
  days,
  setDays,
  error,
  reload,
  preview = false,
}: {
  preview?: boolean;
  data: Usage | null;
  days: number;
  setDays: (days: number) => void;
  error: string | null;
  reload: () => void;
}) {
  const [tab, setTab] = useState<"models" | "sources">("models");
  const [selected, setSelected] = useState<string | null>(null);
  const current = data?.period_days === days ? data : null;
  const rows =
    tab === "models"
      ? current?.providers.map((row) => ({
          ...row,
          key: `${row.provider}/${row.model}`,
          label: row.model,
          sub: row.provider,
        }))
      : current?.sources.map((row) => ({
          ...row,
          key: row.source,
          label: row.source,
          sub: "Input channel",
        }));
  const chosen = rows?.find((row) => row.key === selected) || rows?.[0];
  const total =
    (current?.totals.input_tokens || 0) + (current?.totals.output_tokens || 0);
  const daily =
    current?.days.map((day) => {
      const row = current.daily.find((row) => row.day === day);
      return (row?.input_tokens || 0) + (row?.output_tokens || 0);
    }) || [];
  const cumulative = daily.map((_, index) =>
    daily.slice(0, index + 1).reduce((sum, value) => sum + value, 0),
  );
  const max = Math.max(1, ...cumulative);
  const points = cumulative.map(
    (value, index) =>
      `${20 + (index / Math.max(1, cumulative.length - 1)) * 760},${190 - (value / max) * 160}`,
  );
  const detailDaily =
    current?.days.map((day) =>
      (tab === "models"
        ? current.daily_by_model.filter(
            (row) =>
              `${row.provider}/${row.model}` === chosen?.key && row.day === day,
          )
        : current.daily_by_source.filter(
            (row) => row.source === chosen?.key && row.day === day,
          )
      ).reduce((sum, row) => sum + row.input_tokens + row.output_tokens, 0),
    ) || [];
  const detailMax = Math.max(1, ...detailDaily);
  if (!current)
    return (
      <RemoteState title="Local usage ledger" error={error} onRetry={reload} />
    );
  return (
    <div className="operations-view">
      <div className="operations-toolbar">
        <span>
          <Database size={14} /> Local usage ledger
        </span>
        <div>
          <Select
            aria-label="Usage period"
            value={String(days)}
            onValueChange={(value) => setDays(Number(value))}
            options={[7, 30, 90].map((value) => ({
              value: String(value),
              label: `Last ${value} days`,
            }))}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw size={14} />}
            onClick={reload}
          >
            Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!current}
            icon={<ArrowDownToLine size={14} />}
            onClick={() => exportJson(current, "fennvox-usage.json")}
          >
            Export
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="operations-error">
          {error}
        </p>
      )}
      <div
        className={`operations-split ${!current && !error ? "operations-loading" : ""}`}
        aria-busy={!current && !error}
      >
        <div className="operations-primary">
          <section className="usage-hero operation-surface">
            <div className="surface-padding">
              <p>Reported model usage</p>
              <div className="usage-total">
                <strong>{current ? number(total) : "···"}</strong>
                <span>tokens</span>
                <Badge tone="info">
                  {current?.totals.turns ?? "···"} turns
                </Badge>
              </div>
              <p>
                {current.totals.unreported_turns} turns with missing or partial
                usage · UTC calendar days
              </p>
              <div className="usage-line">
                <svg
                  viewBox="0 0 800 225"
                  role="img"
                  aria-label={`Cumulative reported tokens: ${total}`}
                >
                  <defs>
                    <linearGradient id="usage-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor="#4ba8ec" stopOpacity=".18" />
                      <stop offset="1" stopColor="#4ba8ec" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[30, 110, 190].map((y) => (
                    <line
                      key={y}
                      x1="20"
                      x2="780"
                      y1={y}
                      y2={y}
                      stroke="#303033"
                      strokeDasharray="3 5"
                    />
                  ))}
                  {points.length > 0 && (
                    <>
                      <path
                        d={`M20,190 L${points.join(" L")} L780,190 Z`}
                        fill="url(#usage-fill)"
                      />
                      <polyline
                        points={points.join(" ")}
                        fill="none"
                        stroke="#4ba8ec"
                        strokeWidth="2"
                        className="draw-line"
                        pathLength="1"
                      />
                    </>
                  )}
                  <text x="20" y="217">
                    {current?.days[0]?.slice(5)}
                  </text>
                  <text x="780" y="217" textAnchor="end">
                    {current?.days.at(-1)?.slice(5)}
                  </text>
                </svg>
                {current && !current.totals.turns && (
                  <span className="plot-empty mascot-plot-empty"><FennMascot size={49} expression="ready"/> Usage appears after a conversation turn</span>
                )}
              </div>
            </div>
            <div className="usage-footer">
              {[
                ["Sessions", current?.totals.sessions],
                ["Input tokens", current?.totals.input_tokens],
                ["Output tokens", current?.totals.output_tokens],
                [
                  "Complete reports",
                  current
                    ? current.totals.turns - current.totals.unreported_turns
                    : undefined,
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>
                    {typeof value === "number" ? number(value) : "···"}
                  </strong>
                </div>
              ))}
            </div>
          </section>
          <div className="section-caption">
            <span>Where it went</span>
            <div className="segmented">
              {(["models", "sources"] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={tab === value}
                  onClick={() => {
                    setTab(value);
                    setSelected(null);
                  }}
                >
                  {value === "models" ? "Models" : "Channels"}
                </button>
              ))}
            </div>
          </div>
          <section className="usage-rows operation-surface">
            {rows?.length ? (
              rows.map((row, index) => {
                const count = row.input_tokens + row.output_tokens;
                return (
                  <button
                    key={row.key}
                    className={chosen?.key === row.key ? "is-selected" : ""}
                    onClick={() => setSelected(row.key)}
                  >
                    <i
                      style={{
                        background: ["#e3a35d", "#b38aeb", "#64bca2"][
                          index % 3
                        ],
                      }}
                    />
                    <div>
                      <strong>{row.label}</strong>
                      <small>{row.sub}</small>
                    </div>
                    <div className="row-track">
                      <span
                        style={{
                          width: `${total ? (count / total) * 100 : 0}%`,
                          background: ["#e3a35d", "#b38aeb", "#64bca2"][
                            index % 3
                          ],
                        }}
                      />
                    </div>
                    <span>{number(count)}</span>
                    <small>
                      {total ? Math.round((count / total) * 100) : 0}%
                    </small>
                    <ChevronRight size={14} />
                  </button>
                );
              })
            ) : (
              <div className="surface-padding muted">
                No metered turns in this period.
              </div>
            )}
          </section>
          <div className="section-caption">
            <span>Recent turns</span>
            <span>Latest 80 · available token reports</span>
          </div>
          <div className="usage-table operation-surface">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Model / channel</th>
                  <th>Tokens</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {current?.records.map((row) => (
                  <tr key={row.id}>
                    <td title={row.at}>
                      {preview ? new Date(row.at).toISOString().slice(11, 16) + " UTC" : new Date(row.at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td>
                      <strong>{row.model}</strong>
                      <small>
                        {row.source} · {row.session_id.slice(0, 8)}
                      </small>
                    </td>
                    <td>
                      {row.input_tokens === null
                        ? "Unknown"
                        : `${number(row.input_tokens + (row.output_tokens || 0))}${row.usage_complete ? "" : " + ?"}`}
                    </td>
                    <td>
                      <Badge
                        tone={
                          row.outcome === "completed"
                            ? "success"
                            : row.outcome === "error"
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {row.outcome}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!current?.records.length && (
              <p className="surface-padding muted">No recent turns.</p>
            )}
          </div>
        </div>
        <aside className="operations-detail operation-surface">
          <div className="detail-tab">
            <Database size={13} />
            {chosen?.sub || "Metering"}
          </div>
          <div className="surface-padding">
            <span className="detail-eyebrow">
              Selected {tab === "models" ? "model" : "channel"}
            </span>
            <h2>{chosen?.label || "No usage yet"}</h2>
            <div className="detail-number">
              {chosen
                ? number(chosen.input_tokens + chosen.output_tokens)
                : "0"}
              <span> tokens</span>
            </div>
            <p>
              {chosen?.turns || 0} turns · {chosen?.unreported_turns || 0}{" "}
              incomplete
            </p>
            <h3>Day by day</h3>
            <div
              className="daily-bars"
              role="img"
              aria-label="Daily reported tokens for selected group"
            >
              {detailDaily.map((value, index) => (
                <i
                  key={index}
                  title={`${current?.days[index]}: ${value} tokens`}
                  style={{
                    height: `${(value / detailMax) * 100}%`,
                    opacity: value ? 1 : 0.15,
                  }}
                />
              ))}
            </div>
            <div className="detail-facts">
              {[
                [
                  "Input audio",
                  duration((chosen?.audio_input_seconds || 0) * 1000),
                ],
                [
                  "Synthesized audio",
                  duration((chosen?.audio_output_seconds || 0) * 1000),
                ],
                ["STT time", duration(chosen?.stt_ms || 0)],
                ["LLM time", duration(chosen?.llm_ms || 0)],
                ["TTS time", duration(chosen?.tts_ms || 0)],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <h3>
              <Info size={14} /> Measurement notes
            </h3>
            <ul className="measurement-notes">
              {current?.measurement_notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <div className="policy-note">
              <ArrowUpRight size={15} />
              <div>
                <strong>Metering foundation</strong>
                <p>
                  Provider, model, units and unique turn IDs are recorded.
                  Pricing is not configured.
                </p>
              </div>
            </div>
            <small className="muted">
              Ledger started{" "}
              {current
                ? preview ? new Date(current.coverage_started_at).toISOString().slice(0, 10) : new Date(current.coverage_started_at).toLocaleDateString()
                : "···"}
            </small>
          </div>
        </aside>
      </div>
    </div>
  );
}
