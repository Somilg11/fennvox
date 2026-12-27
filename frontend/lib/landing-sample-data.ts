import type { Analytics } from "@/components/analytics-dashboard";
import type { Permissions, Units, Usage } from "@/components/operations-data";

/** Explicitly illustrative fixtures for the public landing page. Never persisted. */
const days = Array.from(
  { length: 30 },
  (_, index) => `2026-12-${String(index + 1).padStart(2, "0")}`,
);
const tools = [
  "lookup_equipment",
  "list_existing_tickets",
  "draft_ticket",
  "create_ticket",
];
export const LANDING_SAMPLE_PERMISSIONS: Permissions = {
  scope: "Illustrative workspace policy",
  confirmation_required: true,
  audit: [],
  rules: tools.map((name, index) => ({
    name,
    label: [
      "Look up equipment",
      "Read existing tickets",
      "Prepare a ticket draft",
      "Create a maintenance ticket",
    ][index],
    category: index < 2 ? "Read" : "Write",
    description:
      "Illustrative policy. Ticket creation requires explicit confirmation.",
    confirmation: index === 3,
    enabled: true,
    updated: "2026-12-24T09:00:00Z",
  })),
};
const daily = days.map((day, index) => ({
  day,
  input_tokens: 12500 + index * 970 + (index % 4) * 2300,
  output_tokens: 3400 + index * 240 + (index % 3) * 650,
}));
const inputTokens = daily.reduce((sum, item) => sum + item.input_tokens, 0);
const outputTokens = daily.reduce((sum, item) => sum + item.output_tokens, 0);
const totals: Units = {
  turns: 1286,
  sessions: 186,
  input_tokens: inputTokens,
  output_tokens: outputTokens,
  unreported_turns: 8,
  audio_input_seconds: 23820,
  audio_output_seconds: 18740,
  stt_ms: 248600,
  llm_ms: 932800,
  tts_ms: 174300,
  tool_ms: 82100,
};
function portion(fraction: number): Units {
  return Object.fromEntries(
    Object.entries(totals).map(([key, value]) => [
      key,
      Math.round(value * fraction),
    ]),
  ) as Units;
}
export const LANDING_SAMPLE_USAGE: Usage = {
  days,
  period_days: 30,
  totals,
  providers: [
    { ...portion(0.62), provider: "groq", model: "openai/gpt-oss-20b" },
    { ...portion(0.38), provider: "gemini", model: "gemini-2.5-flash" },
  ],
  sources: [
    { ...portion(0.84), source: "microphone" },
    { ...portion(0.16), source: "text" },
  ],
  daily,
  daily_by_model: daily.flatMap((row) => [
    {
      ...row,
      provider: "groq",
      model: "openai/gpt-oss-20b",
      input_tokens: Math.round(row.input_tokens * 0.62),
      output_tokens: Math.round(row.output_tokens * 0.62),
    },
    {
      ...row,
      provider: "gemini",
      model: "gemini-2.5-flash",
      input_tokens: row.input_tokens - Math.round(row.input_tokens * 0.62),
      output_tokens: row.output_tokens - Math.round(row.output_tokens * 0.62),
    },
  ]),
  daily_by_source: daily.flatMap((row) => [
    {
      ...row,
      source: "microphone",
      input_tokens: Math.round(row.input_tokens * 0.84),
      output_tokens: Math.round(row.output_tokens * 0.84),
    },
    {
      ...row,
      source: "text",
      input_tokens: row.input_tokens - Math.round(row.input_tokens * 0.84),
      output_tokens: row.output_tokens - Math.round(row.output_tokens * 0.84),
    },
  ]),
  records: Array.from({ length: 12 }, (_, index) => ({
    id: `sample-turn-${index}`,
    session_id: `sample-session-${index % 5}`,
    at: `2026-12-24T09:${String(index * 3).padStart(2, "0")}:00Z`,
    provider: "groq",
    model: "openai/gpt-oss-20b",
    source: index % 4 ? "microphone" : "text",
    outcome: "completed",
    usage_complete: true,
    input_tokens: 1320 + index * 170,
    output_tokens: 380 + index * 45,
    audio_input_seconds: 14 + index,
    audio_output_seconds: 9 + index,
  })),
  outcomes: [
    { outcome: "completed", count: 1248 },
    { outcome: "interrupted", count: 32 },
    { outcome: "failed", count: 6 },
  ],
  coverage_started_at: "2026-12-01T00:00:00Z",
  measurement_notes: [
    "Illustrative landing-page data. Not production usage or a performance benchmark.",
  ],
};
const activityDays = days.slice(-14);
const toolActivity = activityDays.flatMap((day, index) =>
  tools.map((name, toolIndex) => ({
    day,
    name,
    count: [18, 12, 7, 5][toolIndex] + ((index * (toolIndex + 2)) % 13),
  })),
);
export const LANDING_SAMPLE_ANALYTICS: Analytics = {
  conversations: 186,
  tickets: toolActivity
    .filter((item) => item.name === "create_ticket")
    .reduce((sum, item) => sum + item.count, 0),
  interruptions: 32,
  tokens: { input: inputTokens, output: outputTokens },
  turns: Array.from({ length: 24 }, (_, index) => ({
    source: "microphone",
    usage_complete: true,
    stt_ms: 170 + ((index * 31) % 120),
    llm_ms: 480 + ((index * 43) % 360),
    tts_ms: 110 + ((index * 23) % 110),
    first_audio_ms: 760 + ((index * 41) % 480),
    tokens: { input: 1320 + index * 170, output: 380 + index * 45 },
  })),
  tool_outcomes: {
    success: toolActivity.reduce((sum, item) => sum + item.count, 0) - 6,
    failure: 6,
  },
  playback_stops: [{ ms: 76 }, { ms: 93 }, { ms: 112 }, { ms: 86 }],
  activity_days: activityDays,
  tool_activity: toolActivity,
  daily_sessions: activityDays.map((day, index) => ({
    day,
    count: 8 + (index % 6),
  })),
  window: "Illustrative 14-day sample",
  state_time: {
    listening: 178000,
    processing: 94000,
    speaking: 222000,
    transcribing: 48600,
  },
  permissions: LANDING_SAMPLE_PERMISSIONS,
};
export const LANDING_SAMPLE_SESSIONS = [
  {
    id: "sample-conveyor",
    started: "2026-12-24T09:24:00Z",
    ended: "2026-12-24T09:27:00Z",
    provider: "Conveyor inspection",
    model: "Draft reviewed · ticket confirmed",
  },
  {
    id: "sample-pump",
    started: "2026-12-24T08:42:00Z",
    ended: "2026-12-24T08:45:00Z",
    provider: "Pump maintenance",
    model: "Equipment verified · report saved",
  },
  {
    id: "sample-forklift",
    started: "2026-12-24T08:16:00Z",
    ended: "2026-12-24T08:19:00Z",
    provider: "Forklift service",
    model: "Existing ticket found",
  },
  {
    id: "sample-motor",
    started: "2026-12-24T07:50:00Z",
    ended: "2026-12-24T07:52:00Z",
    provider: "Motor vibration",
    model: "Draft prepared · awaiting review",
  },
];
