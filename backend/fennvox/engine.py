"""An input-independent response task with epochs, backpressure and playback acknowledgments."""

import asyncio
import base64
import contextlib
import json
import re
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

import numpy as np

from .audio import Endpoint, PCMProtocol
from .config import Settings
from .metering import TurnMeter
from .models import Models, VADState
from .provider import Provider
from .store import Store, now
from .tools import QUESTIONS, Tools, speech_for

STATES = {"idle", "listening", "transcribing", "thinking", "speaking", "interrupted", "error"}
CONFIRM = re.compile(
    r"^(?:confirm ticket|confirm the ticket|yes confirm ticket|yes create the ticket)[.!? ]*$", re.I
)


class Session:
    def __init__(
        self,
        settings: Settings,
        store: Store,
        models: Models,
        provider: Provider,
        send: Callable[[dict], Awaitable[None]],
        session_id: str | None = None,
    ) -> None:
        self.id = session_id or str(uuid.uuid4())
        self.settings, self.store, self.models, self.provider = settings, store, models, provider
        self.send = send
        self.tools = Tools(store, self.id)
        self.protocol = PCMProtocol()
        self.endpoint = Endpoint(
            settings.silence_ms, settings.pre_roll_ms, settings.max_utterance_ms
        )
        self.vad = VADState(models.vad)
        self.history: list[dict[str, Any]] = []
        self.task: asyncio.Task | None = None
        self.response_id = 0
        self.state = "idle"
        self.sequence = 0
        self.pending: dict[int, asyncio.Event] = {}
        self.end_of_speech = 0.0
        self.interrupted_at = 0.0
        self.metrics: dict[str, Any] = {}
        self.tokens = {"input": 0, "output": 0}
        self.closed = False
        self.state_changed_at = time.perf_counter()
        self.meter_tasks: set[asyncio.Task] = set()

    @staticmethod
    def trim_history(history: list[dict[str, Any]]) -> None:
        while len(history) > 32:
            next_user = next(
                (i for i, message in enumerate(history[1:], 1) if message["role"] == "user"),
                len(history),
            )
            del history[:next_user]

    async def emit(self, kind: str, **data: Any) -> None:
        self.sequence += 1
        await self.send(
            {"type": kind, "event_seq": self.sequence, "response_id": self.response_id, **data}
        )

    async def status(self, state: str) -> None:
        if state not in STATES:
            raise ValueError("Unknown state")
        previous = self.state
        changed = time.perf_counter()
        elapsed = (changed - self.state_changed_at) * 1000
        self.state = state
        if previous != state:
            self.state_changed_at = changed
        await self.emit("state", state=state)
        if previous != state and previous != "idle":
            await self.store.event(self.id, "state_interval", {"state": previous, "ms": elapsed})

    async def start(self) -> None:
        await self.store.execute(
            "INSERT INTO sessions VALUES (?,?,?,?,?)",
            (
                self.id,
                now(),
                None,
                self.settings.provider,
                self.settings.model,
            ),
        )
        await self.emit("ready", session_id=self.id, sample_rate=16000, frame_samples=512)
        await self.status("listening")

    async def interrupt(self) -> None:
        busy = self.task is not None and not self.task.done()
        self.response_id += 1
        if busy and self.task:
            self.task.cancel()
            self.interrupted_at = time.perf_counter()
        for event in self.pending.values():
            event.set()
        self.pending.clear()
        # Stop playback before persistence so a busy database cannot delay barge-in.
        await self.emit("clear", interrupted=busy)
        if busy:
            await self.status("interrupted")
            await self.store.event(self.id, "interruption", {"response_id": self.response_id})

    def current(self, response_id: int) -> bool:
        return response_id == self.response_id and not self.closed

    async def audio(self, data: bytes) -> None:
        frame = self.protocol.decode(data)
        probability = await self.models.probability(self.vad, frame)
        started, utterance = self.endpoint.push(frame, probability)
        if started:
            await self.interrupt()
            await self.status("listening")
        if utterance is not None:
            self.end_of_speech = time.perf_counter() - self.endpoint.silence_frames * 0.032
            await self.interrupt()
            rid = self.response_id
            self.task = asyncio.create_task(self.turn(rid, audio=utterance))

    async def text(self, text: str, draft_id: str | None = None) -> None:
        await self.interrupt()
        self.end_of_speech = time.perf_counter()
        self.task = asyncio.create_task(self.turn(self.response_id, text=text, draft_id=draft_id))

    async def speak(self, rid: int, text: str) -> None:
        metrics = self.metrics
        if not self.current(rid):
            return
        await self.emit("transcript", role="assistant", text=text, final=True)
        await self.store.event(self.id, "transcript", {"role": "assistant", "text": text})
        for sentence in re.split(r"(?<=[.!?])\s+", text):
            if not self.current(rid):
                return
            start = time.perf_counter()
            try:
                pcm, rate = await asyncio.wait_for(self.models.synthesize(sentence), timeout=20)
            finally:
                metrics["tts_ms"] = metrics.get("tts_ms", 0) + (time.perf_counter() - start) * 1000
            metrics["audio_output_seconds"] = metrics.get("audio_output_seconds", 0) + len(pcm) / (
                2 * rate
            )
            if not self.current(rid):
                return
            # Chunking caps messages at ~43 KiB and limits scheduled playback to four chunks.
            for offset in range(0, len(pcm), 32000):
                while len(self.pending) >= 4:
                    await asyncio.wait_for(next(iter(self.pending.values())).wait(), 15)
                if not self.current(rid):
                    return
                chunk_id = self.sequence + 1
                self.pending[chunk_id] = asyncio.Event()
                await self.status("speaking")
                await self.emit(
                    "audio",
                    chunk_id=chunk_id,
                    sample_rate=rate,
                    pcm=base64.b64encode(pcm[offset : offset + 32000]).decode(),
                )

    async def turn(
        self, rid: int, audio: np.ndarray | None = None, text: str = "", draft_id: str | None = None
    ) -> None:
        source = "microphone" if audio is not None else "text"
        meter = TurnMeter(self.id, self.settings.provider, self.settings.model, source)
        meter.metrics = {
            "source": source,
            "audio_input_seconds": len(audio) / 16000 if audio is not None else 0,
        }
        self.metrics = meter.metrics
        self.tokens = meter.tokens
        turn_history = [*self.history]
        try:
            async with asyncio.timeout(90):
                if audio is not None:
                    await self.status("transcribing")
                    start = time.perf_counter()
                    try:
                        text = await self.models.transcribe(audio)
                    finally:
                        meter.metrics["stt_ms"] = (time.perf_counter() - start) * 1000
                if not text.strip() or not self.current(rid):
                    meter.outcome = "empty" if not text.strip() else "interrupted"
                    return
                await self.emit("transcript", role="user", text=text, final=True)
                await self.store.event(self.id, "transcript", {"role": "user", "text": text})
                turn_history.append({"role": "user", "content": text})
                self.history = turn_history
                self.trim_history(turn_history)
                await self.status("thinking")
                active = self.tools.active_draft
                if active and ((draft_id == active) or CONFIRM.fullmatch(text.strip())):
                    self.tools.confirmed = active
                    result = await self.execute_tool(
                        "create_ticket", {"draft_id": active, "confirmation": True}
                    )
                    await self.speak(rid, speech_for("create_ticket", result))
                    turn_history.append({"role": "assistant", "content": json.dumps(result)})
                else:
                    for _ in range(5):
                        start = time.perf_counter()
                        meter.metrics["llm_calls"] = meter.metrics.get("llm_calls", 0) + 1
                        try:
                            call, message = await self.provider.decide(
                                turn_history, meter.add_usage
                            )
                        finally:
                            meter.metrics["llm_ms"] = (
                                meter.metrics.get("llm_ms", 0)
                                + (time.perf_counter() - start) * 1000
                            )
                        if not self.current(rid):
                            return
                        if call["name"] == "ask":
                            args = call["arguments"]
                            if set(args) != {"field"} or args["field"] not in QUESTIONS:
                                raise ValueError("Invalid clarification")
                            answer = QUESTIONS[args["field"]]
                            await self.speak(rid, answer)
                            turn_history.append({"role": "assistant", "content": answer})
                            break
                        result = await self.execute_tool(call["name"], call["arguments"])
                        turn_history.extend(
                            [
                                message,
                                {
                                    "role": "tool",
                                    "tool_call_id": call["id"],
                                    "content": json.dumps(result),
                                },
                            ]
                        )
                        await self.speak(rid, speech_for(call["name"], result))
                        if "error" in result or call["name"] in ("draft_ticket", "create_ticket"):
                            break
                    else:
                        raise ValueError("Tool step budget exceeded")
                # Keep complete user-turn groups so trimming never leaves orphan tool messages.
                self.history = turn_history
                self.trim_history(self.history)
                while self.pending:
                    await asyncio.wait_for(next(iter(self.pending.values())).wait(), 15)
                await self.emit("response_done")
        except asyncio.CancelledError:
            meter.outcome = "interrupted"
            raise
        except Exception as exc:
            meter.outcome = "error"
            if self.current(rid):
                for event in self.pending.values():
                    event.set()
                self.pending.clear()
                await self.emit("clear", interrupted=False)
                await self.status("error")
                await self.emit(
                    "error",
                    message="Response failed. Check provider and model setup, then retry.",
                    code=type(exc).__name__,
                )
                await self.store.event(self.id, "failure", {"code": type(exc).__name__})
        finally:
            if not self.current(rid) and meter.outcome == "completed":
                meter.outcome = "interrupted"
            record_task = asyncio.create_task(self.store.record_usage(meter.record()))
            self.meter_tasks.add(record_task)
            record_task.add_done_callback(self.meter_tasks.discard)
            await asyncio.shield(record_task)
            if self.current(rid):
                await self.store.event(
                    self.id,
                    "turn",
                    {
                        **meter.metrics,
                        "tokens": meter.tokens,
                        "usage_complete": meter.record()["usage_complete"],
                    },
                )
                await self.status("listening")

    async def execute_tool(self, name: str, arguments: dict) -> dict:
        metrics = self.metrics
        call_id = str(uuid.uuid4())
        await self.emit("tool", name=name, call_id=call_id, status="running", arguments=arguments)
        tool_started = time.perf_counter()
        try:
            result = await self.tools.run(name, arguments)
        except (ValueError, KeyError) as exc:
            result = {"error": str(exc)[:300]}
        metrics["tool_ms"] = metrics.get("tool_ms", 0) + (time.perf_counter() - tool_started) * 1000
        await self.store.event(
            self.id, "tool", {"name": name, "ok": "error" not in result, "result": result}
        )
        await self.emit(
            "tool",
            name=name,
            call_id=call_id,
            status="error" if "error" in result else "success",
            result=result,
        )
        if "draft" in result:
            await self.emit("draft", draft=result["draft"])
            await self.tools.presented(result["draft"]["id"])
        if "ticket" in result:
            await self.emit("ticket", ticket=result["ticket"])
        return result

    async def acknowledgment(self, message: dict) -> None:
        if message.get("response_id") != self.response_id:
            return
        if message["type"] == "played":
            chunk_id = message.get("chunk_id")
            if not isinstance(chunk_id, int):
                return
            event = self.pending.pop(chunk_id, None)
            if event:
                event.set()
        elif message["type"] == "playback_started" and "first_audio_ms" not in self.metrics:
            value = (time.perf_counter() - self.end_of_speech) * 1000
            self.metrics["first_audio_ms"] = value
            await self.emit("latency", milliseconds=round(value))
        elif message["type"] == "playback_stopped" and self.interrupted_at:
            if message.get("had_audio") is True:
                await self.store.event(
                    self.id,
                    "playback_stop",
                    {
                        "ms": (time.perf_counter() - self.interrupted_at) * 1000,
                        "source": "browser_ack",
                    },
                )
            self.interrupted_at = 0

    async def close(self) -> None:
        self.closed = True
        if self.task:
            self.task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self.task
        if self.meter_tasks:
            await asyncio.gather(*self.meter_tasks)
        if self.state != "idle":
            await self.store.event(
                self.id,
                "state_interval",
                {"state": self.state, "ms": (time.perf_counter() - self.state_changed_at) * 1000},
            )
            self.state = "idle"
        await self.store.execute("UPDATE sessions SET ended=? WHERE id=?", (now(), self.id))
