"""Połączenie z rejestratorem kluczem dostępu, który pozwala tylko oglądać."""
import re

import aiohttp

from .const import VERSION

ALLOWED = re.compile(r"status|events|snapshot/[a-z0-9_]+\.jpg|events/\d+(/card)?\.jpg|events/\d+\.mp4|segments/[a-z0-9_]+|video/\d+")


class Refused(Exception):
    """Zły klucz."""


class Nvr:
    def __init__(self, session: aiohttp.ClientSession, url: str, token: str):
        self.session, self.url = session, url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}", "X-Kamery-NVR": VERSION}

    def get(self, path, **kw):
        headers = {**self.headers, **kw.pop("headers", {})}
        return self.session.get(f"{self.url}/api/{path}", headers=headers, allow_redirects=False, **kw)

    async def status(self):
        async with self.get("status", timeout=aiohttp.ClientTimeout(total=10)) as r:
            if r.status == 401:
                raise Refused
            r.raise_for_status()
            return await r.json()

    async def picture(self, cam):
        async with self.get(f"snapshot/{cam}.jpg", timeout=aiohttp.ClientTimeout(total=10)) as r:
            return await r.read() if r.status == 200 else None

    async def last_picture(self, cam):
        slow = aiohttp.ClientTimeout(total=10)
        async with self.get("events", params={"camera": cam, "limit": 1}, timeout=slow) as r:
            found = await r.json() if r.status == 200 else []
        if not found:
            return None
        async with self.get(f"events/{found[0]['id']}.jpg", timeout=slow) as r:
            return await r.read() if r.status == 200 else None

    async def enter(self, cookies):
        """Sesja panelu dla pełnego klucza. Zwraca {} dla klucza tylko do oglądania."""
        headers = {**self.headers, **({"Cookie": cookies} if cookies else {})}
        async with self.session.post(f"{self.url}/api/enter", headers=headers, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=10)) as r:
            return await r.json() if r.status == 200 else {}

    async def full(self):
        async with self.get("rights", timeout=aiohttp.ClientTimeout(total=10)) as r:
            return r.status == 200 and (await r.json())["full"]

    async def follow(self, done):
        """Stan kamer bez odpytywania: rejestrator sam przysyła każdą zmianę."""
        async with self.socket() as ws:
            await ws.send_str('{"id": 1, "status": true}')
            async for m in ws:
                if m.type == aiohttp.WSMsgType.TEXT and "status" in (body := m.json()):
                    done(body["status"])

    def socket(self):
        return self.session.ws_connect(re.sub("^http", "ws", self.url) + "/api/multi", headers=self.headers, max_msg_size=0, heartbeat=30)
