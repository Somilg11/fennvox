/** Wire contracts documented from the existing browser transport and FastAPI implementation. */
export type AudioContractEntry = {
  id: string;
  group: string;
  title: string;
  summary: string;
  direction: "input" | "output" | "local";
  encoding: string;
  value: string;
  source: string;
  signature: string;
  rules: string[];
  usedBy: string[];
};
export const AUDIO_CONTRACT_GROUPS = [
  { id: "framing", label: "Input framing", color: "#b597da" },
  { id: "events", label: "Conversation events", color: "#58a9db" },
  { id: "playback", label: "Playback & interruption", color: "#71bca0" },
  { id: "bounds", label: "Safety & buffering", color: "#dca566" },
];
export const AUDIO_CONTRACT: AudioContractEntry[] = [
  {
    id: "magic",
    group: "framing",
    title: "Packet identity",
    summary: "FVX1 magic at byte offset 0",
    direction: "input",
    encoding: "4 raw bytes",
    value: "0–3",
    source: "backend/fennvox/audio.py · PCMProtocol.decode",
    signature: "Offset 0..3\n46 56 58 31  // ASCII: FVX1",
    rules: [
      "Every input packet starts with the exact FVX1 magic.",
      "Packets with a different magic are rejected before VAD.",
    ],
    usedBy: ["AudioWorklet PCM transport", "PCMProtocol.decode"],
  },
  {
    id: "sequence",
    group: "framing",
    title: "Strict frame sequence",
    summary: "uint32 sequence at byte offset 4",
    direction: "input",
    encoding: "uint32 · little endian",
    value: "4–7",
    source: "frontend/lib/ordering.mjs · pcmPacket",
    signature:
      "Offset 4..7\nsequence: uint32 (little endian)\nfirst sequence = 0",
    rules: [
      "Sequence starts at zero for each socket.",
      "The decoder requires the next exact sequence. Gaps, duplicates and out-of-order frames are rejected.",
    ],
    usedBy: ["pcmPacket(buffer, sequence)", "PCMProtocol.sequence"],
  },
  {
    id: "rate",
    group: "framing",
    title: "Explicit input sample rate",
    summary: "16000 Hz at byte offset 8",
    direction: "input",
    encoding: "uint32 · little endian",
    value: "8–11",
    source: "backend/fennvox/audio.py · RATE",
    signature: "Offset 8..11\n80 3e 00 00  // uint32: 16000",
    rules: [
      "The browser resamples the actual AudioContext input rate to 16 kHz.",
      "The server rejects a packet carrying any other rate.",
    ],
    usedBy: ["Continuous FIR resampler", "PCMProtocol.decode"],
  },
  {
    id: "payload",
    group: "framing",
    title: "Mono PCM payload",
    summary: "512 signed PCM16 samples per 32 ms frame",
    direction: "input",
    encoding: "int16 · little endian",
    value: "1,024 bytes",
    source: "backend/fennvox/audio.py · FRAME / HEADER",
    signature:
      "Offset 12..1035\n512 × signed int16\nmono · 16000 samples/second\npacket size = 12 + 512 × 2 = 1036 bytes",
    rules: [
      "Each packet has exactly 1,036 bytes, including its 12-byte header.",
      "PCM values are normalized by 32768 before VAD and transcription.",
      "Raw input stays in bounded memory; the application does not retain microphone recordings.",
    ],
    usedBy: ["AudioWorklet output", "Endpoint.push", "Models.transcribe"],
  },
  {
    id: "ready",
    group: "events",
    title: "Ready handshake",
    summary: "Do not send frames until the session is ready",
    direction: "output",
    encoding: "JSON event",
    value: "ready",
    source: "backend/fennvox/engine.py · Session.start",
    signature:
      "ready {\n  session_id: string,\n  sample_rate: 16000,\n  frame_samples: 512,\n  event_seq: increasing integer,\n  response_id: integer\n}",
    rules: [
      "The server admits and initializes the session before emitting ready.",
      "The browser waits for ready before transmitting microphone frames.",
    ],
    usedBy: ["useVoice socket lifecycle", "Session.start"],
  },
  {
    id: "state",
    group: "events",
    title: "State and response ordering",
    summary: "Increasing event_seq with the current response_id",
    direction: "output",
    encoding: "JSON event",
    value: "state",
    source: "backend/fennvox/engine.py · emit / status",
    signature:
      "state {\n  state: idle | listening | transcribing | thinking\n       | speaking | interrupted | error,\n  event_seq: increasing integer,\n  response_id: current epoch\n}",
    rules: [
      "Session events carry the current response epoch and an increasing event sequence.",
      "The browser rejects stale response output after adopting a new epoch.",
    ],
    usedBy: ["Live status and four-state orb", "Response epoch gate"],
  },
  {
    id: "transcript",
    group: "events",
    title: "Final transcript",
    summary: "User speech and grounded assistant speech",
    direction: "output",
    encoding: "JSON event",
    value: "transcript",
    source: "backend/fennvox/engine.py · turn / speak",
    signature:
      "transcript {\n  role: user | assistant,\n  text: string,\n  final: true,\n  event_seq: integer,\n  response_id: integer\n}",
    rules: [
      "Whisper emits completed utterance transcripts only.",
      "No provisional partial text is presented as a final result.",
      "Assistant speech is rendered from clarification templates or successful tool evidence.",
    ],
    usedBy: ["Live transcript", "Persisted session transcript"],
  },
  {
    id: "tool",
    group: "events",
    title: "Tool activity and review",
    summary: "Validated tool results, drafts and ticket outcomes",
    direction: "output",
    encoding: "JSON events",
    value: "tool / draft / ticket",
    source: "backend/fennvox/engine.py · execute_tool",
    signature:
      "tool { call_id, name, status, arguments? | result? }\ndraft { draft }\nticket { ticket }\n// All include event_seq and response_id",
    rules: [
      "call_id reconciles a running tool with its completed result.",
      "Only a successful create_ticket result supplies a stored ticket ID.",
      "The active draft must be presented and explicitly confirmed before creation.",
    ],
    usedBy: ["Tool activity inspector", "Ticket approval panel"],
  },
  {
    id: "text",
    group: "events",
    title: "Text report and explicit confirmation",
    summary: "Control messages share the session socket",
    direction: "input",
    encoding: "JSON controls",
    value: "text / confirm",
    source: "backend/fennvox/app.py · consume",
    signature:
      "text { text: string }  // 1..1000 characters\nconfirm { draft_id: active session draft ID }",
    rules: [
      "Text length and JSON shape are checked server-side.",
      "The socket identifies the session; a client cannot select another session's draft.",
      "The LLM cannot grant itself a confirmation capability.",
    ],
    usedBy: ["Text fallback", "Explicit confirmation control"],
  },
  {
    id: "lifecycle",
    group: "events",
    title: "Heartbeat and graceful end",
    summary: "Connection liveness and explicit termination",
    direction: "input",
    encoding: "JSON controls",
    value: "ping / end",
    source: "backend/fennvox/app.py · receive",
    signature:
      "client → server: ping {}\nserver → client: pong {}\nclient → server: end {}\n// Each control uses a type field",
    rules: [
      "Heartbeat ping receives pong without entering the audio queue.",
      "End terminates the receive task and closes the session gracefully.",
      "The receive operation times out after 30 seconds without input.",
    ],
    usedBy: ["Socket heartbeat", "End Call"],
  },
  {
    id: "audio",
    group: "playback",
    title: "Sentence-sized speech chunks",
    summary: "PCM16 output carries its actual source rate",
    direction: "output",
    encoding: "JSON + base64 PCM16",
    value: "audio",
    source: "backend/fennvox/engine.py · speak",
    signature:
      "audio {\n  chunk_id: integer,\n  response_id: current epoch,\n  sample_rate: actual Piper output rate,\n  pcm: base64 little-endian PCM16,\n  event_seq: integer\n}",
    rules: [
      "At most 32,000 PCM bytes are encoded in one outgoing chunk.",
      "The browser constructs AudioBuffers using the transmitted source rate.",
      "Web Audio handles output-device resampling. Input and output rates need not match.",
    ],
    usedBy: ["Piper synthesis worker", "Ordered browser playback"],
  },
  {
    id: "played",
    group: "playback",
    title: "Playback acknowledgments",
    summary: "Played chunks release response backpressure",
    direction: "input",
    encoding: "JSON controls",
    value: "played / started",
    source: "backend/fennvox/engine.py · acknowledgment",
    signature:
      "played { chunk_id, response_id }\nplayback_started { response_id }",
    rules: [
      "played is sent from AudioBufferSource.onended.",
      "Acknowledgments release the bounded four-chunk playback window.",
      "playback_started records the first scheduled buffer start, not acoustic sound output.",
    ],
    usedBy: ["Pending playback window", "First-audio latency observation"],
  },
  {
    id: "clear",
    group: "playback",
    title: "Barge-in cancellation",
    summary: "Advance the epoch and clear every queued source",
    direction: "output",
    encoding: "JSON event",
    value: "clear",
    source: "backend/fennvox/engine.py · interrupt",
    signature:
      "clear {\n  response_id: new epoch,\n  interrupted: boolean,\n  event_seq: integer\n}",
    rules: [
      "The server emits clear before persistence so database work cannot delay playback stop.",
      "The browser stops sources, clears timers and discards stale output.",
      "Cancellation cannot kill native inference already running; late results are rejected.",
    ],
    usedBy: ["VAD speech-start interruption", "clearScheduledPlayback"],
  },
  {
    id: "stopped",
    group: "playback",
    title: "Playback stop observation",
    summary: "Acknowledge local clearing, including whether audio existed",
    direction: "input",
    encoding: "JSON control",
    value: "playback_stopped",
    source: "frontend/lib/use-voice.ts · playback clearing",
    signature:
      "playback_stopped {\n  response_id: current epoch,\n  had_audio: boolean\n}",
    rules: [
      "A stop-latency observation is recorded only when audio was scheduled.",
      "The metric does not include speech-onset detection or establish sound leaving the speaker.",
    ],
    usedBy: ["Interruption stop latency", "Session analytics"],
  },
  {
    id: "window",
    group: "bounds",
    title: "Bounded transport and playback",
    summary: "Explicit limits prevent silent backlog growth",
    direction: "local",
    encoding: "Backpressure",
    value: "32 / 4",
    source: "backend/fennvox/app.py · queue; engine.py · pending",
    signature:
      "input queue: 32 messages\nplayback window: 4 outstanding chunks\nclient bufferedAmount ceiling: 32768 bytes",
    rules: [
      "Input overflow ends the session instead of dropping samples silently.",
      "The browser terminates when outgoing buffered audio exceeds 32 KiB.",
      "Playback acknowledgments bypass input backlog so they can release response backpressure.",
    ],
    usedBy: ["Async input/response separation", "Socket queue admission"],
  },
  {
    id: "limits",
    group: "bounds",
    title: "Message and rate limits",
    summary: "Bound audio packets, control JSON and sustained input",
    direction: "local",
    encoding: "Server validation",
    value: "1,036 B / 4k chars",
    source: "backend/fennvox/app.py · receive",
    signature:
      "input PCM packet: exactly 1036 bytes\ncontrol JSON: at most 4096 characters\ncontrol rate: at most 100 / second\naudio admission: 64-frame allowance + 40 frames / second",
    rules: [
      "PCMProtocol validates exact packet size after transport admission.",
      "Malformed JSON, unknown controls and invalid sequence/rate fields are rejected.",
      "The development server also configures a 64 KiB WebSocket transport-message ceiling.",
    ],
    usedBy: ["PCMProtocol.decode", "WebSocket receive guard"],
  },
  {
    id: "vad",
    group: "bounds",
    title: "Utterance boundaries",
    summary: "Pre-roll, silence and maximum duration are configurable",
    direction: "local",
    encoding: "Sample-counted VAD",
    value: "32 ms windows",
    source: "backend/fennvox/audio.py · Endpoint",
    signature:
      "start threshold: 0.6\ncontinuation threshold: 0.4\ndefault pre-roll: 576 ms\ndefault end silence: 1000 ms\ndefault maximum utterance: 20000 ms",
    rules: [
      "Silence and maximum-duration bounds round up to complete 32 ms frames.",
      "At least three voiced frames are required for a completed utterance.",
      "The first positive speech-start frame can interrupt even if a short sound never becomes a transcript.",
    ],
    usedBy: ["Silero recurrent state", "Endpoint.push"],
  },
  {
    id: "admission",
    group: "bounds",
    title: "Private admission and retention",
    summary: "Exact Origin, company link and session limit",
    direction: "local",
    encoding: "Local safety boundary",
    value: "Local only",
    source: "backend/fennvox/app.py · websocket / authorize",
    signature:
      "required: configured Origin\nrequired: known company\nrequired: free call slot\nadmin only: signed HttpOnly cookie\nrequired: model/provider readiness\nraw microphone audio: not persisted",
    rules: [
      "Connection and session limits are configurable. Defaults are two active sessions and 900 seconds per session.",
      "API keys remain on the server. Transcript and tool data persist in local SQLite.",
      "The selected LLM receives transcript context; raw microphone audio is processed locally.",
    ],
    usedBy: [
      "Sign-in and WebSocket admission",
      "Session persistence boundary",
    ],
  },
];
