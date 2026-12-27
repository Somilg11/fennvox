"""Company sign-in. Calling and reading a ticket board need no account.

The backend sits behind the frontend's proxy, so every request arrives from this computer.
Network position therefore proves nothing: a signed cookie decides who is an admin.
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass

COOKIE = "fennvox_admin"
LIFETIME = 12 * 3600
MAX_ATTEMPTS = 10
WINDOW = 60


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8", "surrogatepass"), salt=salt, n=2**15, r=8, p=1, maxmem=2**26
    )
    return f"{salt.hex()}:{digest.hex()}"


# Checked when the company is unknown, so the answer takes as long as for a real one.
UNKNOWN = hash_password(secrets.token_hex())


def password_matches(password: str, saved: str | None) -> bool:
    salt, _, _ = (saved or UNKNOWN).partition(":")
    supplied = hash_password(password, bytes.fromhex(salt))
    return hmac.compare_digest(supplied, saved or UNKNOWN) and saved is not None


def password_key(saved: str) -> str:
    """Ties a sign-in to the current password without revealing its hash."""
    return hashlib.sha256(saved.encode()).hexdigest()[:16]


class Limiter:
    """Slows guessing down per company, because the proxy hides who is asking."""

    def __init__(self) -> None:
        self.attempts: dict[str, list[float]] = {}

    def allow(self, key: str) -> bool:
        cutoff = time.monotonic() - WINDOW
        recent = {
            name: [at for at in times if at > cutoff] for name, times in self.attempts.items()
        }
        self.attempts = {name: times for name, times in recent.items() if times}
        times = self.attempts.setdefault(key, [])
        if len(times) >= MAX_ATTEMPTS:
            return False
        times.append(time.monotonic())
        return True

    def clear(self, key: str) -> None:
        self.attempts.pop(key, None)


@dataclass(frozen=True)
class Admin:
    company: str
    name: str
    key: str
    role: str = "admin"


class Access:
    def __init__(self, secret: str) -> None:
        self.secret = secret.encode()

    def sign(self, body: str) -> str:
        return hmac.new(self.secret, body.encode(), hashlib.sha256).hexdigest()

    def issue(self, admin: Admin) -> str:
        payload = {
            "company": admin.company,
            "name": admin.name,
            "key": admin.key,
            "role": admin.role,
            "until": int(time.time()) + LIFETIME,
        }
        body = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
        return f"{body}.{self.sign(body)}"

    def read(self, cookie: str) -> Admin | None:
        body, _, signature = cookie.partition(".")
        # Compare bytes: compare_digest raises TypeError for non-ASCII strings.
        supplied = signature.encode("utf-8", "surrogateescape")
        if not body.isascii() or not hmac.compare_digest(supplied, self.sign(body).encode()):
            return None
        payload = json.loads(base64.urlsafe_b64decode(body))
        if payload["until"] < time.time():
            return None
        return Admin(
            payload["company"],
            payload["name"],
            payload.get("key", ""),
            payload.get("role", "admin"),
        )
