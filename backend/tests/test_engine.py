import asyncio
import contextlib
import json


async def drain(result):
    for _ in range(300):
        for chunk_id in list(result.session.pending):
            await result.session.acknowledgment(
                {"type": "played", "chunk_id": chunk_id, "response_id": result.session.response_id}
            )
        if result.session.task.done():
            await result.session.task
            return
        await asyncio.sleep(0.001)
    raise AssertionError("Response did not finish")


async def test_message_order_and_final_transcripts(factory):
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor is noisy")
    await drain(result)
    events = result.events
    assert [e["event_seq"] for e in events] == list(range(1, len(events) + 1))
    transcript = [e for e in events if e["type"] == "transcript"]
    assert [e["role"] for e in transcript] == ["user", "assistant"]
    assert all(e["final"] for e in transcript)
    assert result.session.state == "listening"
    await result.session.close()


async def test_cancel_pending_inference_rejects_stale_audio(factory, models):
    entered, release = asyncio.Event(), asyncio.Event()

    async def slow(text):
        entered.set()
        try:
            await release.wait()
        except asyncio.CancelledError:
            # Simulates a native worker that completes after task cancellation.
            await release.wait()
        return bytes(320), 16000

    models.synthesize = slow
    result = factory()
    await result.session.start()
    await result.session.text("The motor is loud")
    old = result.session.task
    await entered.wait()
    rid = result.session.response_id
    await result.session.interrupt()
    release.set()
    with contextlib.suppress(asyncio.CancelledError):
        await old
    assert not result.session.current(rid)
    assert not any(e["type"] == "audio" for e in result.events)
    assert result.session.pending == {}
    assert result.session.history[0]["content"] == "The motor is loud"
    await result.session.close()


async def test_provider_error_recovers_and_is_recorded(factory, provider, store):
    async def fail(*_):
        raise TimeoutError("do not leak provider secret")

    provider.decide = fail
    result = factory()
    await result.session.start()
    await result.session.text("Hello")
    await drain(result)
    assert any(e["type"] == "error" for e in result.events)
    assert "secret" not in json.dumps(result.events)
    assert result.session.state == "listening"
    assert len(await store.query("SELECT * FROM events WHERE kind='failure'")) == 1
    await result.session.close()


async def test_session_context_and_stale_ack_isolation(factory):
    a, b = factory(), factory()
    a.session.pending[1] = asyncio.Event()
    await a.session.acknowledgment({"type": "played", "chunk_id": 1, "response_id": -1})
    assert not a.session.pending[1].is_set()
    assert b.session.history == [] and b.session.pending == {}
    await a.session.interrupt()
    assert not a.session.pending


async def test_llm_cannot_confirm_draft_and_voice_exact_confirmation_works(factory, store):
    result = factory()
    session = result.session
    await session.start()
    await session.execute_tool("lookup_equipment", {"asset_id": "CV-04"})
    lookup_events = [event for event in result.events if event["type"] == "tool"]
    assert lookup_events[0]["call_id"] == lookup_events[1]["call_id"]
    assert [event["status"] for event in lookup_events] == ["running", "success"]
    draft_result = await session.execute_tool(
        "draft_ticket",
        {"asset_id": "CV-04", "issue": "Conveyor motor is grinding", "reported_urgency": "high"},
    )
    draft_id = draft_result["draft"]["id"]
    failed = await session.execute_tool(
        "create_ticket", {"draft_id": draft_id, "confirmation": True}
    )
    assert "error" in failed
    assert len(await store.query("SELECT * FROM tickets")) == 0
    await session.text("confirm ticket")
    await drain(result)
    assert len(await store.query("SELECT * FROM tickets")) == 1
    assert any(e["type"] == "ticket" for e in result.events)
    await session.close()


async def test_false_confirmation_is_rejected(factory, provider, store):
    result = factory()
    await result.session.start()
    await result.session.execute_tool("lookup_equipment", {"asset_id": "CV-04"})
    await result.session.execute_tool(
        "draft_ticket",
        {"asset_id": "CV-04", "issue": "Motor is overheating", "reported_urgency": "high"},
    )
    await result.session.text("Do not confirm ticket")
    await drain(result)
    assert len(await store.query("SELECT * FROM tickets")) == 0
    assert len(provider.calls) == 1
    await result.session.close()


async def test_pcm_pipeline_detects_new_speech_while_response_inference_runs(factory, models):
    import numpy as np
    from fennvox.audio import HEADER

    entered = asyncio.Event()

    async def slow(_):
        entered.set()
        await asyncio.Event().wait()

    models.synthesize = slow
    result = factory()
    await result.session.start()
    sequence = 0

    async def frames(count, value):
        nonlocal sequence
        for _ in range(count):
            pcm = np.full(512, value, dtype="<i2").tobytes()
            await result.session.audio(HEADER.pack(b"FVX1", sequence, 16000) + pcm)
            sequence += 1

    await frames(4, 16000)
    await frames(20, 0)
    await entered.wait()
    old = result.session.task
    old_id = result.session.response_id
    await frames(1, 16000)
    await asyncio.sleep(0)
    assert result.session.response_id > old_id
    assert result.session.state == "listening"
    with contextlib.suppress(asyncio.CancelledError):
        await old
    assert any(e["type"] == "clear" and e["interrupted"] for e in result.events)
    assert result.session.endpoint.active
    await result.session.close()


async def test_bounded_playback_window_blocks_producer(factory, models):
    async def large(_):
        return bytes(32000 * 10), 16000

    models.synthesize = large
    result = factory()
    await result.session.start()
    await result.session.text("Help with forklift")
    for _ in range(100):
        if len(result.session.pending) == 4:
            break
        await asyncio.sleep(0.001)
    assert len(result.session.pending) == 4
    assert len([e for e in result.events if e["type"] == "audio"]) == 4
    await result.session.interrupt()
    with contextlib.suppress(asyncio.CancelledError):
        await result.session.task
    assert not result.session.pending
    await result.session.close()


def test_history_trimming_preserves_complete_tool_groups(factory):
    result = factory()
    history = []
    for _ in range(20):
        history.extend(
            [
                {"role": "user", "content": "fault"},
                {"role": "assistant", "tool_calls": [{"id": "x"}]},
                {"role": "tool", "tool_call_id": "x", "content": "{}"},
            ]
        )
        result.session.trim_history(history)
        assert len(history) <= 32
        assert history[0]["role"] == "user"
        assert len(history) % 3 == 0
