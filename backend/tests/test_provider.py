import asyncio
import json

import httpx
import pytest
from fennvox.config import Settings
from fennvox.provider import BASE_URLS, Provider
from openai import AsyncOpenAI, AuthenticationError, RateLimitError


def adapter(provider_name, handler):
    settings = Settings(provider=provider_name, model="test-model")
    result = Provider(settings)
    result.configured = True
    result.client = AsyncOpenAI(
        api_key="fake-test-key",
        base_url=BASE_URLS[provider_name],
        max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )
    return result


@pytest.mark.parametrize("provider_name", ["gemini", "groq", "openai", "sarvam"])
async def test_streamed_tool_fragments_and_usage(provider_name):
    def handler(request):
        body = json.loads(request.content)
        assert body["stream"] is True
        assert body["tool_choice"] == "required"
        assert len(body["tools"]) == 6
        events = []
        for index, fragment in enumerate(['{"asset_', 'id":"CV-', '04"}']):
            function = {"arguments": fragment}
            if index == 0:
                function["name"] = "lookup_equipment"
            events.append(
                {
                    "id": "chat1",
                    "object": "chat.completion.chunk",
                    "created": 0,
                    "model": "test-model",
                    "choices": [
                        {
                            "index": 0,
                            "delta": {
                                "tool_calls": [
                                    {
                                        "index": 0,
                                        "id": "call-1" if index == 0 else None,
                                        "type": "function",
                                        "function": function,
                                    }
                                ]
                            },
                            "finish_reason": None,
                        }
                    ],
                }
            )
        events.append(
            {
                "id": "chat1",
                "object": "chat.completion.chunk",
                "created": 0,
                "model": "test-model",
                "choices": [],
                "usage": {"prompt_tokens": 20, "completion_tokens": 8, "total_tokens": 28},
            }
        )
        sse = "".join(f"data: {json.dumps(event)}\n\n" for event in events) + "data: [DONE]\n\n"
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, text=sse)

    provider = adapter(provider_name, handler)
    usage = []
    call, message = await provider.decide(
        [{"role": "user", "content": "Look up conveyor"}], usage.append
    )
    assert call["arguments"] == {"asset_id": "CV-04"}
    assert call["name"] == "lookup_equipment"
    assert message["tool_calls"][0]["id"] == "call-1"
    assert usage == [{"input": 20, "output": 8}]
    await provider.client.close()


@pytest.mark.parametrize("status,error", [(401, AuthenticationError), (429, RateLimitError)])
async def test_provider_http_errors_are_not_retried(status, error):
    calls = 0

    def handler(request):
        nonlocal calls
        calls += 1
        return httpx.Response(status, json={"error": {"message": "synthetic provider failure"}})

    provider = adapter("groq", handler)
    with pytest.raises(error):
        await provider.decide([], lambda _: None)
    assert calls == 1
    await provider.client.close()


async def test_cancellation_propagates_through_provider_request():
    entered = asyncio.Event()

    async def handler(request):
        entered.set()
        await asyncio.Event().wait()

    provider = adapter("gemini", handler)
    task = asyncio.create_task(provider.decide([], lambda _: None))
    await entered.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    await provider.client.close()
