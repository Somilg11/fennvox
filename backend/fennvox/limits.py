"""Keeps public call links from using up the speech credits."""

import ipaddress
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from urllib.parse import urlsplit

from .config import Settings
from .store import Store

COOLDOWN = 3600
# A shorter call than this could not raise a ticket.
SHORTEST = 30


def visitor(headers: Mapping[str, str], settings: Settings) -> str | None:
    """Who is calling, by network address. None means this computer, which has no limit.

    The host in front of the app must set the header itself. When it is missing, every caller
    shares one allowance, so a wrong setting makes the limit stricter and never removes it.
    """
    if all(urlsplit(origin).hostname in ("localhost", "127.0.0.1") for origin in settings.origins):
        return None
    # Proxies add to the end of a list, so its last entry is the only one a caller cannot write.
    value = headers.get(settings.client_ip_header, "").split(",")[-1].strip()
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return "unknown"
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        # One home or phone has a whole /64 to pick addresses from.
        return str(ipaddress.ip_network((address, 64), strict=False))
    return str(address)


class VisitorLimit:
    """A few calls, then a pause of one hour. Addresses are held in memory only."""

    def __init__(self) -> None:
        self.calls: dict[str, list[float]] = {}

    def allow(self, who: str, most: int) -> bool:
        now = time.monotonic()
        # The pause counts from the last call, so it is a full hour.
        self.calls = {key: times for key, times in self.calls.items() if now - times[-1] < COOLDOWN}
        times = self.calls.setdefault(who, [])
        if len(times) >= most:
            return False
        times.append(now)
        return True

    def give_back(self, who: str) -> None:
        if times := self.calls.get(who):
            times.pop()
            if not times:
                del self.calls[who]


class DailyMinutes:
    """One allowance of call time for the whole server, renewed at midnight UTC.

    A call books its longest possible length first and returns the rest when it ends. Several
    calls at once, or a crash during one, can therefore never pass the limit.
    """

    def __init__(self, store: Store) -> None:
        self.store = store

    async def book(self, longest: float, minutes: int) -> tuple[str, float] | None:
        """The day and the seconds granted, or None when today's allowance is used up."""
        day = datetime.now(UTC).date().isoformat()
        async with self.store.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            row = await (
                await db.execute("SELECT seconds FROM call_time WHERE day=?", (day,))
            ).fetchone()
            left = minutes * 60 - (row["seconds"] if row else 0)
            granted = min(longest, left)
            if granted < min(SHORTEST, longest):
                await db.rollback()
                return None
            await db.execute(
                "INSERT INTO call_time VALUES (?,?) "
                "ON CONFLICT(day) DO UPDATE SET seconds=seconds+excluded.seconds",
                (day, granted),
            )
            await db.commit()
        return day, granted

    async def give_back(self, day: str, seconds: float) -> None:
        await self.store.execute(
            "UPDATE call_time SET seconds=max(0,seconds-?) WHERE day=?", (max(0, seconds), day)
        )
