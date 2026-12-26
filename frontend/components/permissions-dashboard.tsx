"use client";
import { useState } from "react";
import {
  Check,
  ChevronRight,
  Eye,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { FennMascot } from "./ui/fenn-mascot";
import { RemoteState } from "./remote-state";
import { API } from "@/lib/use-voice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/affect-button";
import { useRemote, type Permissions } from "./operations-data";
const modes = [
  {
    id: "read",
    label: "Read only",
    icon: Eye,
    description:
      "Look up assets and tickets. Drafting and creation stay blocked.",
  },
  {
    id: "confirm",
    label: "Confirm writes",
    icon: ShieldCheck,
    description: "Prepare drafts independently. Ask before creating a ticket.",
  },
  {
    id: "blocked",
    label: "Blocked",
    icon: ShieldOff,
    description: "Disable all tool actions. Conversation remains available.",
  },
] as const;
const contracts: Record<string, string[]> = {
  lookup_equipment: [
    "asset_id or equipment name",
    "Returns synthetic equipment records",
    "Unknown equipment returns no matches",
  ],
  list_existing_tickets: [
    "asset_id",
    "Asset must be verified in this session",
    "Returns actual stored ticket records",
  ],
  draft_ticket: [
    "asset_id, issue, reported_urgency",
    "Issue and urgency validated server-side",
    "Draft must be presented before confirmation",
  ],
  create_ticket: [
    "draft_id, confirmation",
    "Explicit confirmation of the active draft",
    "Atomic duplicate prevention and idempotency",
  ],
};
export function PermissionsDashboard() {
  const { data, error, reload, replace } =
    useRemote<Permissions>("permissions");
  const [selected, setSelected] = useState("create_ticket");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const policy = data;
  const rule = policy?.rules.find((row) => row.name === selected);
  const enabled = policy?.rules.filter((row) => row.enabled).length || 0;
  const mode =
    enabled === 0
      ? "blocked"
      : enabled === 4
        ? "confirm"
        : policy?.rules.every(
              (row) => row.enabled === (row.category === "Read"),
            )
          ? "read"
          : "custom";
  async function update(rules: Record<string, boolean>) {
    setSaving(true);
    setSaveError(null);
    setNotice(null);
    try {
      const response = await fetch(`${API}/api/permissions`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      if (!response.ok)
        throw new Error(`Policy update failed (${response.status}).`);
      replace(await response.json());
      setNotice("Policy saved. Server checks apply to the next tool action.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save policy.",
      );
    } finally {
      setSaving(false);
    }
  }
  if (!policy)
    return (
      <RemoteState
        title="Local workspace policy"
        error={error}
        onRetry={reload}
      />
    );
  return (
    <div className="operations-view">
      <div className="operations-toolbar">
        <span>
          <ShieldCheck size={14} /> Local workspace policy
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={14} />}
          onClick={() => {
            reload();
          }}
        >
          Refresh
        </Button>
      </div>
      {(error || saveError) && (
        <p role="alert" className="operations-error mascot-inline-notice">
          <FennMascot size={34} expression="alert"/>{saveError || error}
        </p>
      )}
      {notice && (
        <p className="operations-notice mascot-inline-notice" role="status">
          <FennMascot size={35} expression="saved"/>
          {notice}
        </p>
      )}
      <div className="operations-split" aria-busy={!policy || saving}>
        <div className="operations-primary">
          <div className="section-caption">
            <span>How much it does on its own</span>
            {mode === "custom" && <Badge>Custom policy</Badge>}
          </div>
          <section className="operation-surface policy-modes">
            <div className="policy-mode-grid">
              {modes.map((item) => (
                <button
                  key={item.id}
                  disabled={!policy || saving}
                  aria-pressed={mode === item.id}
                  onClick={() =>
                    update(
                      Object.fromEntries(
                        policy!.rules.map((row) => [
                          row.name,
                          item.id === "confirm" ||
                            (item.id === "read" && row.category === "Read"),
                        ]),
                      ),
                    )
                  }
                >
                  <item.icon size={17} />
                  <div>
                    <strong>{item.label}</strong>
                    <p>{item.description}</p>
                  </div>
                  {mode === item.id && <Check size={13} />}
                </button>
              ))}
            </div>
            <div className="policy-summary">
              <span>
                <strong>{enabled}</strong> enabled ·{" "}
                <strong>{4 - enabled}</strong> blocked · writes require
                confirmation
              </span>
              <div className="policy-meter">
                <i style={{ flex: enabled || 0.001, background: "#4ba8ec" }} />
                <i
                  style={{ flex: 4 - enabled || 0.001, background: "#55555a" }}
                />
              </div>
            </div>
          </section>
          <div className="section-caption">
            <span>Tool capabilities</span>
            <span>4 server-enforced rules</span>
          </div>
          <section className="operation-surface policy-tools">
            {policy?.rules.map((row) => (
              <div
                key={row.name}
                className={row.name === selected ? "is-selected" : ""}
              >
                <button
                  className="policy-tool-select"
                  onClick={() => setSelected(row.name)}
                >
                  <span
                    className={`capability-icon ${row.category.toLowerCase()}`}
                  >
                    {row.confirmation ? (
                      <LockKeyhole size={17} />
                    ) : row.category === "Read" ? (
                      <Eye size={17} />
                    ) : (
                      <SlidersHorizontal size={17} />
                    )}
                  </span>
                  <div>
                    <strong>{row.label}</strong>
                    <small>{row.name}</small>
                  </div>
                  <ChevronRight size={14} />
                </button>
                <label>
                  <span
                    className={`policy-dot ${row.enabled ? "enabled" : ""}`}
                  />
                  <Select
                    aria-label={`${row.label} permission`}
                    disabled={saving}
                    value={row.enabled ? "enabled" : "blocked"}
                    onValueChange={(value) =>
                      update({ [row.name]: value === "enabled" })
                    }
                    options={[
                      {
                        value: "enabled",
                        label: row.confirmation
                          ? "Ask every time"
                          : "On its own",
                      },
                      { value: "blocked", label: "Blocked" },
                    ]}
                    className="permission-select"
                  />
                </label>
              </div>
            ))}
          </section>
          <div className="section-caption">
            <span>
              <LockKeyhole size={13} /> Fixed safeguards
            </span>
          </div>
          <section className="operation-surface safeguard-list">
            {[
              [
                "Explicit ticket confirmation",
                "The server requires a confirmation grant for the active draft. No policy mode bypasses it.",
              ],
              [
                "Grounded equipment records",
                "Tools operate on synthetic assets. Unknown IDs cannot become verified equipment.",
              ],
              [
                "Microphone and audio",
                "Microphone access requires browser permission. Raw audio retention is disabled by default.",
              ],
              [
                "Local workspace access",
                "Private API access, connection limits and bounded sessions remain enforced.",
              ],
            ].map(([title, text]) => (
              <div key={title}>
                <ShieldCheck size={15} />
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
                <LockKeyhole size={13} />
              </div>
            ))}
          </section>
        </div>
        <aside className="operations-detail operation-surface">
          <div className="detail-tab">
            <ShieldCheck size={13} />
            Capability details
          </div>
          <div className="surface-padding">
            <span className="capability-icon write">
              <LockKeyhole size={20} />
            </span>
            <h2>{rule?.label || "Loading policy"}</h2>
            <p>{rule?.description}</p>
            <Badge tone={rule?.enabled ? "info" : "neutral"} dot>
              {rule?.enabled
                ? rule.confirmation
                  ? "Ask every time"
                  : "Allowed independently"
                : "Blocked"}
            </Badge>
            <h3>Server contract</h3>
            <ul className="contract-list">
              {(contracts[selected] || []).map((text) => (
                <li key={text}>
                  <Check size={13} />
                  {text}
                </li>
              ))}
            </ul>
            <div className="policy-note">
              <LockKeyhole size={15} />
              <div>
                <strong>Confirmation stays locked</strong>
                <p>
                  Only a successful tool result can mark a maintenance ticket as
                  created.
                </p>
              </div>
            </div>
            <h3>Policy changes</h3>
            <div className="policy-audit">
              {policy?.audit.length ? (
                policy.audit.map((item) => (
                  <article key={item.id}>
                    <span className="audit-node" />
                    <time dateTime={item.at}>
                      {new Date(item.at).toLocaleString()}
                    </time>
                    {Object.entries(item.changes).map(([name, change]) => (
                      <p key={name}>
                        <strong>{name.replaceAll("_", " ")}</strong>
                        <small>
                          {change.before ? "Enabled" : "Blocked"} →{" "}
                          {change.after ? "Enabled" : "Blocked"}
                        </small>
                      </p>
                    ))}
                  </article>
                ))
              ) : (
                <div className="policy-mascot-empty"><FennMascot size={50} expression="locked"/><p className="muted">No policy changes recorded. Default policy asks before creating tickets.</p></div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
