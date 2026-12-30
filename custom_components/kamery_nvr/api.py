"""Połączenie z rejestratorem kluczem dostępu, który pozwala tylko oglądać."""
import hashlib
import hmac
import re
import time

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

    def _sign(self, cam):
        until = int(time.time()) + 86400
        key = hashlib.sha256(self.headers["Authorization"].removeprefix("Bearer ").encode()).hexdigest()
        return until, hmac.new(key.encode(), f"stream:{cam}:{until}".encode(), hashlib.sha256).hexdigest()

    def stream(self, cam):
        """Adres obrazu na żywo ważny dobę. Podpis zamiast klucza, bo adres trafia do dziennika Home Assistant."""
        until, sign = self._sign(cam)
        return f"{self.url}/api/stream/{cam}.ts?until={until}&sign={sign}"

    def screen(self, cam):
        """Adres dla Nest Huba prosto z rejestratora, bez pośrednictwa Home Assistant. Certyfikatu z sieci lokalnej ekran by nie przyjął."""
        until, sign = self._sign(cam)
        return f"{self.url}/api/stream/{cam}/{until}/{sign}/live.m3u8" if self.url.startswith("http://") else None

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
