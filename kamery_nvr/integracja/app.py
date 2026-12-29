"""Cały panel rejestratora w bocznym menu Home Assistant.

Przeglądarka nie dołącza logowania Home Assistant do ramki, dlatego zalogowana osoba dostaje przepustkę
w ciasteczku. Sam panel ma własne logowanie. Administrator Home Assistant wchodzi bez niego tylko wtedy, gdy właściciel
utworzył w panelu pełny klucz. Klucz zostaje na serwerze, przeglądarka go nie dostaje.
"""
import asyncio
import hashlib
import hmac
import re
import time
from http.cookies import CookieError, SimpleCookie

import aiohttp
from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from yarl import URL

ROOT = "/api/kamery_nvr/app/"
GATE = "kamery_nvr_gate"
HOUR = 3600
AUTO = "kamery_nvr_auto"  # kto dostał sesję bez hasła
SESSIONS = ("nvr_session", "nvr_session_s")
SEND = ("Content-Type", "Content-Length", "Range", "If-None-Match", "If-Modified-Since", "If-Range", "Accept", "User-Agent")
BACK = ("Content-Type", "Content-Length", "Content-Range", "Content-Disposition", "Accept-Ranges", "Cache-Control", "ETag", "Last-Modified",
        "Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy")
# Przepustka wygasła: okno wokół ramki poprosi o nową i wczyta panel jeszcze raz.
EXPIRED = "<!doctype html><meta charset=utf-8><p>Odświeżam dostęp…</p><script>parent.postMessage('kamery-nvr-enter', location.origin)</script>"


def _sign(nvr, until):
    key = hashlib.sha256(b"panel:" + nvr.headers["Authorization"].encode()).digest()
    return hmac.new(key, str(until).encode(), hashlib.sha256).hexdigest()


def allowed(nvr, value):
    until, _, sign = (value or "").partition(".")
    return until.isascii() and until.isdigit() and int(until) > time.time() and hmac.compare_digest(sign.encode(), _sign(nvr, int(until)).encode())


class Enter(HomeAssistantView):
    """Przepustka dla osoby zalogowanej w Home Assistant."""
    url = ROOT + "ha-enter"  # pod adresem panelu, żeby przeglądarka dołączyła jego ciasteczka
    name = "api:kamery_nvr:enter"

    def __init__(self, box):
        self.box = box

    async def post(self, request):
        nvr = self.box.get("nvr")
        if not nvr:
            return web.Response(status=404)
        until, user = int(time.time()) + HOUR, request["hass_user"]
        res, mark = self.json({"ok": True}), request.cookies.get(AUTO)
        have = "; ".join(f"{k}={request.cookies[k]}" for k in SESSIONS if k in request.cookies)
        if mark and mark != user.id:  # ta sama przeglądarka, inna osoba: sesja bez hasła nie przechodzi na nią
            have = ""
            for name in (*SESSIONS, AUTO):
                res.del_cookie(name, path=ROOT)
        if user.is_admin:
            try:
                got = await nvr.enter(have)
            except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
                got = {}
            if got.get("name") in SESSIONS:
                res.set_cookie(got["name"], got["value"], path=ROOT, max_age=got["age"], httponly=True, samesite="Strict", secure=request.secure)
                res.set_cookie(AUTO, user.id, path=ROOT, max_age=got["age"], httponly=True, samesite="Strict", secure=request.secure)
        res.set_cookie(GATE, f"{until}.{_sign(nvr, until)}", path=ROOT, max_age=HOUR, httponly=True, samesite="Strict", secure=request.secure)
        return res


class App(HomeAssistantView):
    url = ROOT + "{path:.*}"
    name = "api:kamery_nvr:app"
    requires_auth = False  # zamiast tego przepustka, sprawdzana w _handle

    def __init__(self, box):
        self.box = box

    async def _handle(self, request, path):
        nvr = self.box.get("nvr")
        if not nvr:
            return web.Response(status=502, text="Rejestrator nie jest połączony")
        if not allowed(nvr, request.cookies.get(GATE)):
            if path.startswith(("api/", "static/")):
                return web.json_response({"detail": "Odśwież stronę"}, status=401)
            return web.Response(status=401, text=EXPIRED, content_type="text/html", headers={"Cache-Control": "no-store"})
        headers = {k: request.headers[k] for k in SEND if k in request.headers}
        headers["Accept-Encoding"] = "identity"
        if cookies := "; ".join(f"{k}={request.cookies[k]}" for k in SESSIONS if k in request.cookies):
            headers["Cookie"] = cookies
        url = nvr.url + request.rel_url.raw_path_qs.removeprefix(ROOT[:-1])
        if request.headers.get("Upgrade", "").lower() == "websocket":
            return await bridge(request, self.box["web"], url, headers)
        try:
            async with self.box["web"].request(request.method, _raw(url), headers=headers, data=request.content if request.body_exists else None,
                                               allow_redirects=False, timeout=aiohttp.ClientTimeout(total=None, connect=10, sock_read=300)) as r:
                out = web.StreamResponse(status=r.status, headers={k: r.headers[k] for k in BACK if k in r.headers})
                if place := r.headers.get("Location"):
                    out.headers["Location"] = ROOT + place[1:] if place.startswith("/") and not place.startswith("//") else ROOT
                for line in r.headers.getall("Set-Cookie", []):
                    _cookie(out, line, request.secure)
                await out.prepare(request)
                async for part in r.content.iter_chunked(65536):
                    await out.write(part)
                await out.write_eof()
                return out
        except (aiohttp.ClientConnectorError, asyncio.TimeoutError):
            return web.Response(status=502, text="Rejestrator nie odpowiada")

    get = post = put = delete = _handle


def _raw(url):
    return URL(url, encoded=True)  # adres bez ponownego kodowania


def _cookie(out, line, secure):
    """Sesja panelu ma obowiązywać tylko pod adresem panelu."""
    try:
        got = SimpleCookie(line)
    except CookieError:
        return
    for name in SESSIONS:
        if m := got.get(name):
            age = int(m["max-age"]) if re.fullmatch(r"\d+", m["max-age"]) else None
            out.set_cookie(name, m.value, path=ROOT, max_age=age, httponly=True, samesite="Strict", secure=secure)


async def bridge(request, session, url, headers):
    try:
        up = await session.ws_connect(_raw(re.sub("^http", "ws", url)), headers={k: headers[k] for k in ("Cookie", "User-Agent", "Authorization") if k in headers}, max_msg_size=0, heartbeat=30)
    except (aiohttp.ClientError, asyncio.TimeoutError):
        return web.Response(status=502)
    down = web.WebSocketResponse(heartbeat=30, max_msg_size=2 ** 20, compress=False)
    try:
        await down.prepare(request)

        async def forward(a, b):
            async for m in a:
                if m.type == aiohttp.WSMsgType.BINARY:
                    await b.send_bytes(m.data)
                elif m.type == aiohttp.WSMsgType.TEXT:
                    await b.send_str(m.data)

        tasks = [asyncio.create_task(forward(up, down)), asyncio.create_task(forward(down, up))]
        try:
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
    finally:
        await up.close()
        await down.close()
    return down


class Rights(HomeAssistantView):
    """Czy klucz jest pełny. Od tego zależy dźwięk na kartach."""
    url = "/api/kamery_nvr/rights"
    name = "api:kamery_nvr:rights"

    def __init__(self, box):
        self.box = box

    async def get(self, request):
        nvr = self.box.get("nvr")
        try:
            return self.json({"sound": bool(nvr and await nvr.full())})
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return web.Response(status=502)


class Sound(HomeAssistantView):
    """Obraz z dźwiękiem jednej kamery. Rejestrator wpuszcza tu tylko pełny klucz."""
    url = "/api/kamery_nvr/sound/{cam}"
    name = "api:kamery_nvr:sound"

    def __init__(self, box):
        self.box = box

    async def get(self, request, cam):
        nvr = self.box.get("nvr")
        if not nvr or not re.fullmatch(r"[a-z0-9_]{1,40}", cam):
            return web.Response(status=404)
        return await bridge(request, self.box["web"], f"{nvr.url}/api/live/{cam}/main", nvr.headers)
