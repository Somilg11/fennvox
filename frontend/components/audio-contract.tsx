"use client";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  ChevronDown,
  Code2,
  FileJson,
  Folder,
  Layers3,
  LockKeyhole,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AUDIO_CONTRACT,
  AUDIO_CONTRACT_GROUPS,
  type AudioContractEntry,
} from "@/lib/audio-contract";
import type { EngineHealth as Health } from "@/lib/use-voice";
import { Button } from "@/components/ui/affect-button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { exportJson } from "./operations-data";
const directionLabel = {
  input: "Browser → server",
  output: "Server → browser",
  local: "Local boundary",
};
export function AudioContract({ health }: { health: Health | null }) {
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("all");
  const [selected, setSelected] = useState("payload");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);
  const entries = AUDIO_CONTRACT.filter(
    (item) =>
      (direction === "all" || item.direction === direction) &&
      `${item.title} ${item.summary} ${item.value} ${item.encoding} ${item.signature}`
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const active = entries.find((item) => item.id === selected) || entries[0];
  const navigable = entries.filter(
    (item) => search || !collapsed.has(item.group),
  );
  const focused =
    navigable.find((item) => item.id === active?.id) || navigable[0];
  function handleKey(event: KeyboardEvent, item: AudioContractEntry) {
    const index = navigable.findIndex((row) => row.id === item.id);
    let next = index;
    if (event.key === "ArrowDown")
      next = Math.min(navigable.length - 1, index + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = navigable.length - 1;
    else return;
    event.preventDefault();
    const target = navigable[next];
    if (!target) return;
    setSelected(target.id);
    const element = list.current?.querySelector<HTMLButtonElement>(
      `[data-contract="${target.id}"]`,
    );
    element?.focus({ preventScroll: true });
    if (element && list.current) {
      const top = element.offsetTop;
      if (top < list.current.scrollTop) list.current.scrollTop = top;
      else if (
        top + element.offsetHeight >
        list.current.scrollTop + list.current.clientHeight
      )
        list.current.scrollTop =
          top + element.offsetHeight - list.current.clientHeight;
    }
  }
  function selectField(id: string) {
    setSearch("");
    setDirection("all");
    setSelected(id);
    setCollapsed(
      (previous) =>
        new Set([...previous].filter((value) => value !== "framing")),
    );
    list.current?.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  return (
    <div className="audio-contract-view">
      <div className="contract-toolbar">
        <div>
          <strong>Audio contract</strong>
          <span>{AUDIO_CONTRACT.length}</span>
          <Badge>FVX1</Badge>
        </div>
        <div>
          <label className="contract-search">
            <Search size={13} />
            <input
              aria-label="Search audio contract"
              placeholder="Search fields, events, limits..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                aria-label="Clear contract search"
                onClick={() => setSearch("")}
              >
                <X size={12} />
              </button>
            )}
          </label>
          <Button
            variant="secondary"
            size="sm"
            icon={<ArrowDownToLine size={13} />}
            onClick={() =>
              exportJson(
                {
                  version: "FVX1",
                  groups: AUDIO_CONTRACT_GROUPS,
                  entries: AUDIO_CONTRACT,
                },
                "fennvox-audio-contract.json",
              )
            }
          >
            Export
          </Button>
        </div>
      </div>
      <div className="contract-split">
        <section className="contract-list-pane">
          <div className="contract-list-tools">
            <span>
              {entries.length} {entries.length === 1 ? "contract" : "contracts"}{" "}
              · implementation reference
            </span>
            <Select
              aria-label="Contract direction"
              value={direction}
              onValueChange={setDirection}
              options={[
                { value: "all", label: "All directions" },
                { value: "input", label: "Browser → server" },
                { value: "output", label: "Server → browser" },
                { value: "local", label: "Local boundaries" },
              ]}
            />
          </div>
          <div
            ref={list}
            className="contract-list"
            role="group"
            aria-label="Grouped audio protocol contracts"
          >
            {AUDIO_CONTRACT_GROUPS.map((group) => {
              const rows = entries.filter((item) => item.group === group.id);
              if (!rows.length) return null;
              const open = !!search || !collapsed.has(group.id);
              return (
                <section className="contract-group" key={group.id}>
                  <button
                    className="contract-group-heading"
                    aria-expanded={open}
                    aria-controls={`contract-group-${group.id}`}
                    disabled={!!search}
                    onClick={() =>
                      setCollapsed((previous) => {
                        const next = new Set(previous);
                        if (next.has(group.id)) next.delete(group.id);
                        else next.add(group.id);
                        return next;
                      })
                    }
                  >
                    <Folder size={14} style={{ color: group.color }} />
                    <strong>{group.label}</strong>
                    <span>{rows.length}</span>
                    <ChevronDown
                      size={13}
                      className={open ? "" : "is-collapsed"}
                    />
                  </button>
                  {open && (
                    <div id={`contract-group-${group.id}`}>
                      {rows.map((item) => (
                        <button
                          key={item.id}
                          data-contract={item.id}
                          className={`contract-row ${active?.id === item.id ? "is-selected" : ""}`}
                          aria-pressed={active?.id === item.id}
                          tabIndex={focused?.id === item.id ? 0 : -1}
                          onClick={() => setSelected(item.id)}
                          onKeyDown={(event) => handleKey(event, item)}
                        >
                          <span className="contract-row-icon">
                            {item.group === "framing" ? (
                              <Braces size={14} />
                            ) : item.direction === "input" ? (
                              <ArrowUpRight size={14} />
                            ) : item.direction === "output" ? (
                              <ArrowDownLeft size={14} />
                            ) : (
                              <ShieldCheck size={14} />
                            )}
                          </span>
                          <span className="contract-row-main">
                            <strong>{item.title}</strong>
                            <small>{item.summary}</small>
                          </span>
                          <span className="contract-row-format">
                            {item.encoding}
                          </span>
                          <code>{item.value}</code>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            {!entries.length && (
              <div className="contract-no-results">
                <Search size={19} />
                <strong>No matching contracts</strong>
                <p>Try a field name, event or direction.</p>
                <button
                  onClick={() => {
                    setSearch("");
                    setDirection("all");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
          <div className="contract-list-footer">
            <LockKeyhole size={12} />
            <span>
              Documented wire behavior. No microphone or inference runs here.
            </span>
          </div>
        </section>
        <aside className="contract-inspector">
          <div className="contract-inspector-tab">
            <FileJson size={13} />
            <span>{active?.title || "Contract details"}</span>
            <Layers3 size={13} />
          </div>
          {active ? (
            <div className="contract-inspector-body">
              <h2>{active.title}</h2>
              <p className="contract-description">{active.summary}</p>
              <dl className="contract-properties">
                <div>
                  <dt>Direction</dt>
                  <dd>{directionLabel[active.direction]}</dd>
                </div>
                <div>
                  <dt>Encoding</dt>
                  <dd>{active.encoding}</dd>
                </div>
                <div>
                  <dt>Field / message</dt>
                  <dd>
                    <code>{active.value}</code>
                  </dd>
                </div>
              </dl>
              <h3>Wire shape</h3>
              <pre className="contract-code">
                <code>{active.signature}</code>
              </pre>
              <p className="contract-shape-note">
                Contract notation, not captured traffic.
              </p>
              <h3>Validation & behavior</h3>
              <ul className="contract-rules">
                {active.rules.map((rule) => (
                  <li key={rule}>
                    <Check size={12} />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              {active.id === "vad" && (
                <div className="contract-runtime">
                  <span>Observed end-of-turn silence</span>
                  <strong>
                    {health
                      ? `${health.silence_ms} ms`
                      : "Backend not observed"}
                  </strong>
                </div>
              )}
              <h3>Where it is used</h3>
              <div className="contract-used">
                {active.usedBy.map((value) => (
                  <div key={value}>
                    <Code2 size={13} />
                    <span>{value}</span>
                  </div>
                ))}
              </div>
              <h3>Implementation source</h3>
              <p className="contract-source">{active.source}</p>
            </div>
          ) : (
            <div className="contract-inspector-body">
              <h2>No contract selected</h2>
              <p>Clear the filters to inspect a packet field or message.</p>
            </div>
          )}
        </aside>
      </div>
      <section className="contract-packet">
        <div>
          <Braces size={14} />
          <strong>Input packet anatomy</strong>
          <span>1,036 bytes · little endian</span>
        </div>
        <div className="contract-byte-map">
          {[
            { id: "magic", title: "Magic", detail: "4 bytes · FVX1" },
            { id: "sequence", title: "Sequence", detail: "4 bytes · uint32" },
            { id: "rate", title: "Sample rate", detail: "4 bytes · 16000" },
            {
              id: "payload",
              title: "PCM payload",
              detail: "1024 bytes · 512 samples",
            },
          ].map((item) => (
            <button
              key={item.id}
              className={`${item.id === "payload" ? "is-payload" : ""} ${active?.id === item.id ? "is-selected" : ""}`}
              onClick={() => selectField(item.id)}
              aria-pressed={active?.id === item.id}
            >
              <strong>{item.title}</strong>
              <code>{item.detail}</code>
              <ArrowRight size={12} />
            </button>
          ))}
        </div>
        <p>
          Header offsets are exact. Payload width is visually compressed for
          readability.
        </p>
      </section>
    </div>
  );
}
