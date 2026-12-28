"""A second look at each ticket: does the reported fault sound dangerous for people?

A worker may call a slipping crane hook "normal". Sarvam Prism gives a probability, and the board
marks the ticket. The mark never changes the urgency a worker gave and never holds a ticket back.
"""

import asyncio
import logging
import time
from typing import Any

import httpx

from .company import Company

logger = logging.getLogger("fennvox.safety")
# Chosen on 25 made-up faults in three languages: all 12 dangers were above it, no other was.
DANGER = 0.9
BATCH = 8
PAUSE = 60
QUESTION = {
    "type": "choice",
    "instructions": "What does the reported fault put at risk?",
    "criteria": {
        "people": "People: fire, smoke, sparks, electric shock, a load that drops or slips, "
        "failing brakes, gas or chemicals, a missing guard, a broken emergency stop, a slippery "
        "floor, a machine that moves by itself",
        "work": "Only the work, the product or the machine: noise, slowness, poor quality, "
        "something that does not close fully, a small leak of water or air, low battery, a "
        "display problem",
    },
}


class SafetyCheck:
    def __init__(self, client: httpx.AsyncClient) -> None:
        self.client = client
        self.running: dict[str, asyncio.Task[None]] = {}
        self.paused_until = 0.0

    async def risk(self, ticket: dict[str, Any]) -> float:
        response = await self.client.post(
            "/v2/systemone",
            json={
                "model": "sarvam-prism",
                "state": {
                    "machine": ticket["asset_name"] or ticket["asset_id"],
                    "reported_fault": ticket["issue"],
                },
                "questions": {"risk": QUESTION},
            },
        )
        response.raise_for_status()
        value = float(response.json()["answers"]["risk"]["probabilities"]["people"])
        if not 0 <= value <= 1:
            raise ValueError("Invalid probability")
        return value

    def watch(self, company: Company, tickets: list[dict[str, Any]]) -> None:
        """Check new tickets in the background. The board, which asks often, shows it next time."""
        new = [ticket for ticket in tickets if ticket["risk"] is None][:BATCH]
        if not new or company.id in self.running or time.monotonic() < self.paused_until:
            return
        task = asyncio.create_task(self.check(company, new))
        self.running[company.id] = task
        task.add_done_callback(lambda _: self.running.pop(company.id, None))

    async def check(self, company: Company, tickets: list[dict[str, Any]]) -> None:
        results = await asyncio.gather(*(self.risk(t) for t in tickets), return_exceptions=True)
        for ticket, result in zip(tickets, results, strict=True):
            if isinstance(result, float):
                await company.save_risk(ticket["id"], result)
            else:
                self.paused_until = time.monotonic() + PAUSE
                logger.warning("Safety check failed: %s", type(result).__name__)


def marked(ticket: dict[str, Any]) -> dict[str, Any]:
    """What the board shows: a mark, not a number that looks more exact than it is."""
    risk = ticket["risk"]
    shown = {key: value for key, value in ticket.items() if key != "risk"}
    danger = risk is not None and risk >= DANGER and ticket["urgency"] != "critical"
    return {**shown, "may_be_dangerous": danger}
