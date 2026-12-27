from fastapi.testclient import TestClient
from fennvox import app as module


def test_websocket_pcm_to_confirmed_ticket_with_mocked_models(tmp_path, monkeypatch):
    import json
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    import numpy as np
    from conftest import HELLO, FakeModels, sign_up
    from fennvox.audio import HEADER
    from fennvox.store import Store

    fake_models = FakeModels()
    fake_models.ready = True
    fake_models.error = None
    fake_models.load = lambda: None
    fake_models.close = lambda: None

    async def decide(history, usage):
        previous = [m for m in history if m["role"] == "tool"]
        names = ["lookup_equipment", "list_existing_tickets", "draft_ticket"]
        index = min(len(previous), 2)
        name = names[index]
        args = {"asset_id": "CV-04"}
        if name == "draft_ticket":
            args.update(issue="Conveyor motor is grinding", reported_urgency="high")
        call_id = f"call-{index}"
        return {"name": name, "arguments": args, "id": call_id}, {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": call_id,
                    "type": "function",
                    "function": {"name": name, "arguments": json.dumps(args)},
                }
            ],
        }

    fake_provider = SimpleNamespace(
        configured=True, decide=decide, client=SimpleNamespace(close=AsyncMock())
    )
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "wire.sqlite3")))
    monkeypatch.setattr(module, "models", fake_models)
    monkeypatch.setattr(module, "provider", fake_provider)
    with TestClient(module.app) as client:
        company = sign_up(client)
        with client.websocket_connect(
            f"/ws?company={company}", headers={"origin": "http://localhost:3000"}
        ) as ws:
            ws.send_json(HELLO)
            assert ws.receive_json()["type"] == "ready"
            for sequence in range(24):
                value = 16000 if sequence < 4 else 0
                ws.send_bytes(
                    HEADER.pack(b"FVX1", sequence, 16000)
                    + np.full(512, value, dtype="<i2").tobytes()
                )
            draft_id = None
            for _ in range(100):
                event = ws.receive_json()
                if event["type"] == "audio":
                    ws.send_json(
                        {
                            "type": "played",
                            "chunk_id": event["chunk_id"],
                            "response_id": event["response_id"],
                        }
                    )
                if event["type"] == "draft":
                    draft_id = event["draft"]["id"]
                if draft_id and event["type"] == "response_done":
                    break
            assert draft_id
            ws.send_json({"type": "confirm", "draft_id": draft_id})
            for _ in range(100):
                event = ws.receive_json()
                if event["type"] == "ticket":
                    assert event["ticket"]["asset_id"] == "CV-04"
                    break
            else:
                raise AssertionError("No ticket event")
            ws.send_json({"type": "end"})
            while ws.receive()["type"] != "websocket.close":
                pass
        board = client.get("/api/board").json()
        assert [ticket["asset_name"] for ticket in board["open"]] == ["Conveyor 04"]
        assert (board["open"][0]["raised_by"], board["open"][0]["raised_phone"]) == (
            "Ravi",
            "9876543210",
        )
        assert client.get("/api/sessions").json()[0]["outcome"] == "ticket_created"


async def test_connection_limit_reserves_before_accept(monkeypatch):
    import asyncio
    import contextlib
    from types import SimpleNamespace

    accepting = asyncio.Event()

    class Socket:
        headers = {"origin": "http://localhost:3000"}
        client = SimpleNamespace(host="127.0.0.1")
        closed = None

        async def accept(self):
            accepting.set()
            await asyncio.Event().wait()

        async def close(self, code):
            self.closed = code

    monkeypatch.setattr(module.settings, "max_sessions", 1)
    monkeypatch.setattr(module, "active", set())
    first, second = Socket(), Socket()
    task = asyncio.create_task(module.websocket(first))
    await accepting.wait()
    assert len(module.active) == 1
    await module.websocket(second)
    assert second.closed == 1008
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task
    assert not module.active
