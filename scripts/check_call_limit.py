"""Check on a deployed site that nobody can escape the call limit by faking an address.

Opens a few calls without speaking, each claiming a different address, and expects the site to
refuse one of them. It uses next to no speech credits, but this connection then has to wait an hour.

    python scripts/check_call_limit.py https://your-app.example your-call-link
"""

import asyncio
import json
import sys

import websockets

NAMES = ("X-Real-IP", "X-Forwarded-For", "Fly-Client-IP", "CF-Connecting-IP", "True-Client-IP")


async def call(site: str, link: str, number: int) -> str:
    address = f"{site.replace('http', 'ws', 1)}/ws?company={link}&language=en-IN"
    faked = {name: f"203.0.113.{number}" for name in NAMES}
    async with websockets.connect(address, origin=site, additional_headers=faked) as socket:
        await socket.send(json.dumps({"type": "hello", "name": "Limit test", "phone": "0" * 10}))
        answer = json.loads(await asyncio.wait_for(socket.recv(), 15))
        if answer["type"] == "ready":
            await socket.send(json.dumps({"type": "end"}))
        return answer.get("code") or answer["type"]


async def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    site, link = sys.argv[1].rstrip("/"), sys.argv[2]
    for number in range(1, 12):
        answer = await call(site, link, number)
        print(f"Call {number}: {answer}")
        if answer == "visitor_limit":
            print("Good: faked addresses do not help.")
            return 0
        if answer != "ready":
            print("The check could not finish.")
            return 2
    print("Not safe: 11 calls got through. Check FENNVOX_CLIENT_IP_HEADER.")
    return 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
