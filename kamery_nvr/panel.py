"""Panel rejestratora kamer w bocznym pasku Home Assistant.

Aplikacja tylko przekazuje ruch między Home Assistant a rejestratorem. Obraz, nagrania i analiza zostają na rejestratorze.
Z pełnym kluczem panel otwiera się bez hasła. Klucz i sesja nie trafiają do przeglądarki.
"""
import asyncio
import html
import json
import logging
import os
import re
import shutil
import time
from http.cookies import CookieError, SimpleCookie
from pathlib import Path
from urllib.parse import urlsplit

import aiohttp
from aiohttp import web
from yarl import URL

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s: %(message)s")
log = logging.getLogger("kamery")
VERSION = os.environ.get("WERSJA", "")
SUPERVISOR = "172.30.32.2"  # tylko stąd przychodzą osoby zalogowane w Home Assistant
SESSIONS = ("nvr_session", "nvr_session_s")
SEND = ("Content-Type", "Content-Length", "Range", "If-None-Match", "If-Modified-Since", "If-Range", "Accept", "User-Agent")
BACK = ("Content-Type", "Content-Length", "Content-Range", "Content-Disposition", "Accept-Ranges", "Cache-Control", "ETag", "Last-Modified",
        "Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy")
OFFLINE = (aiohttp.ClientConnectionError, asyncio.TimeoutError)


def address(text):
    """Adres rejestratora. Brakujące http:// i port zostają uzupełnione."""
    text = (text or "").strip().rstrip("/")
    if not text:
        return ""
    try:
        parts = urlsplit(text if "://" in text else f"http://{text}")
        if parts.scheme not in ("http", "https") or not parts.hostname:
            return ""
        host = f"[{parts.hostname}]" if ":" in parts.hostname else parts.hostname
        return f"{parts.scheme}://{host}:{parts.port or (8443 if parts.scheme == 'https' else 8088)}"
    except ValueError:
        return ""


def note(title, text, again=False, status=200):
    page = (f"<!doctype html><html lang=pl><meta charset=utf-8><meta name=viewport content='width=device-width'>{'<meta http-equiv=refresh content=10>' if again else ''}"
            "<title>Kamery NVR</title><style>body{background:#111315;color:#eceef0;font:16px/1.6 system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh}"
            f"main{{max-width:34em;padding:24px}}h1{{font-size:22px}}</style><main><h1>{html.escape(title)}</h1><p>{html.escape(text)}</p></main></html>")
    return web.Response(status=status, text=page, content_type="text/html", headers={"Cache-Control": "no-store"})


class Panel:
    def __init__(self, url, key):
        self.url, self.key = url, key
        self.session, self.until, self.wait = "", 0, 0
        self.lock = asyncio.Lock()

    async def start(self, _):
        # Rejestrator ma własny certyfikat w sieci lokalnej, więc nie da się go sprawdzić.
        self.web = aiohttp.ClientSession(connector=aiohttp.TCPConnector(ssl=False, limit=0), cookie_jar=aiohttp.DummyCookieJar(), auto_decompress=False)
        if not self.url:
            log.warning("Brak poprawnego adresu rejestratora. Wpisz go w zakładce Konfiguracja.")
            return
        log.info("Rejestrator: %s", self.url)
        try:
            if self.key:
                await self.enter()
        except OFFLINE:
            log.warning("Rejestrator nie odpowiada. Spróbuję ponownie przy otwarciu panelu.")

    async def stop(self, _):
        await self.web.close()

    async def enter(self, stale=None):
        """Sesja z pełnego klucza, wspólna dla administratorów. stale: ciasteczko, które rejestrator właśnie odrzucił."""
        if not self.key:
            return ""
        async with self.lock:
            if self.session and self.session != stale and time.time() < self.until:
                return self.session
            if time.time() < self.wait:
                return ""
            self.session = ""
            headers = {"Authorization": f"Bearer {self.key}", "X-Kamery-NVR-App": VERSION}
            limit = aiohttp.ClientTimeout(total=10)
            async with self.web.post(f"{self.url}/api/enter", headers=headers, allow_redirects=False, timeout=limit) as r:
                try:
                    got = await r.json() if r.status == 200 else {}
                except ValueError:
                    got = {}
            if isinstance(got, dict) and got.get("name") in SESSIONS:
                self.session, self.until = f"{got['name']}={got['value']}", time.time() + got["age"] / 2
                log.info("Połączono z rejestratorem kluczem dostępu")
                return self.session
            self.wait = time.time() + 30
            async with self.web.get(f"{self.url}/api/rights", headers=headers, allow_redirects=False, timeout=limit) as r:
                log.warning("Klucz pozwala tylko oglądać. Utwórz klucz z pełnym dostępem albo loguj się hasłem." if r.status == 200 else
                            "Rejestrator odrzucił klucz. Utwórz nowy w panelu: Ustawienia, Home Assistant.")
            return ""

    async def handle(self, request):
        if request.remote != SUPERVISOR:
            return web.Response(status=403)
        page = not request.path.startswith(("/api/", "/static/"))
        if not self.url:
            return note("Podaj adres rejestratora", "Otwórz Ustawienia → Aplikacje → Kamery NVR → Konfiguracja, wpisz adres rejestratora, np. http://192.168.1.10:8088, "
                                                     "zapisz i uruchom aplikację ponownie.") if page else web.Response(status=503)
        try:
            return await self.forward(request, page)
        except OFFLINE:
            return note("Brak połączenia z rejestratorem", f"Rejestrator {self.url} nie odpowiada. Sprawdź, czy działa i czy adres jest dobry. Spróbuję ponownie za 10 sekund.",
                        True, 502) if page else web.Response(status=502)

    async def forward(self, request, page):
        prefix = request.headers.get("X-Forwarded-Prefix") or request.headers.get("X-Ingress-Path") or ""
        if not re.fullmatch(r"(/[\w-]+)*", prefix, re.A):
            return web.Response(status=400)
        secure = request.headers.get("X-Forwarded-Proto", "").split(",")[0].strip() == "https"
        headers = {k: request.headers[k] for k in SEND if k in request.headers}
        headers["Accept-Encoding"] = "identity"
        own = "; ".join(f"{k}={request.cookies[k]}" for k in SESSIONS if k in request.cookies)
        url = URL(self.url + request.rel_url.raw_path_qs, encoded=True)
        auto, body = await self.enter(), request.content if request.body_exists else None
        while True:
            headers.pop("Cookie", None)
            if cookie := auto or own:
                headers["Cookie"] = cookie
            if request.headers.get("Upgrade", "").lower() == "websocket":
                return await self.bridge(request, url, headers)
            async with self.web.request(request.method, url, headers=headers, data=body, allow_redirects=False,
                                        timeout=aiohttp.ClientTimeout(total=None, connect=10, sock_read=300)) as r:
                place = r.headers.get("Location")
                # Sesja z klucza mogła zniknąć, np. po zmianie hasła: jedna nowa próba.
                if auto and body is None and (r.status == 401 or place == "/login"):
                    fresh = await self.enter(auto)
                    if fresh != auto:
                        auto = fresh
                        continue
                if auto and request.method == "GET" and request.path == "/login":
                    return web.Response(status=302, headers={"Location": f"{prefix}/", "Cache-Control": "no-store"})
                if place and (not place.startswith("/") or place.startswith("//")):
                    return note("Rejestrator wymaga HTTPS", "W konfiguracji aplikacji zmień adres rejestratora na https:// i port 8443, potem uruchom ją ponownie.")
                out = web.StreamResponse(status=r.status, headers={k: r.headers[k] for k in BACK if k in r.headers})
                if place:
                    out.headers["Location"] = prefix + place
                for line in r.headers.getall("Set-Cookie", []):
                    keep(out, line, f"{prefix}/", secure)
                await out.prepare(request)
                async for part in r.content.iter_any():
                    await out.write(part)
                await out.write_eof()
                return out

    async def bridge(self, request, url, headers):
        """Obraz na żywo."""
        try:
            up = await self.web.ws_connect(url.with_scheme("wss" if url.scheme == "https" else "ws"), max_msg_size=0, heartbeat=30,
                                           headers={k: headers[k] for k in ("Cookie", "User-Agent") if k in headers})
        except aiohttp.WSServerHandshakeError as e:
            return web.Response(status=e.status if e.status in (401, 403, 404) else 502)
        down = web.WebSocketResponse(heartbeat=30, max_msg_size=2 ** 20, compress=False)
        tasks = []
        try:
            await down.prepare(request)
            tasks = [asyncio.create_task(copy(up, down)), asyncio.create_task(copy(down, up))]
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            await up.close()
            await down.close()
        return down


async def copy(a, b):
    async for m in a:
        if m.type == aiohttp.WSMsgType.BINARY:
            await b.send_bytes(m.data)
        elif m.type == aiohttp.WSMsgType.TEXT:
            await b.send_str(m.data)


def keep(out, line, path, secure):
    """Sesja po zalogowaniu hasłem obowiązuje tylko pod adresem tej aplikacji."""
    try:
        got = SimpleCookie(line)
    except CookieError:
        return
    for name in SESSIONS:
        if m := got.get(name):
            age = int(m["max-age"]) if m["max-age"].isascii() and m["max-age"].isdigit() else None
            out.set_cookie(name, m.value, path=path, max_age=age, httponly=True, samesite="Strict", secure=secure)


def number(folder):
    """Wersja integracji w katalogu, np. (1, 10, 0). Brak albo uszkodzona: ()."""
    try:
        return tuple(int(x) for x in json.loads((folder / "manifest.json").read_text(encoding="utf-8"))["version"].split("."))
    except (OSError, ValueError, KeyError, AttributeError, TypeError):
        return ()


def install(source=Path("/integracja"), home=Path("/homeassistant")):
    """Wgrywa integrację (czujniki i karty) do Home Assistant, gdy jej brakuje albo jest starsza. True: potrzebny restart."""
    target = home / "custom_components" / "kamery_nvr"
    if not (home / "configuration.yaml").is_file() or target.is_symlink() or number(target) >= number(source):
        return False
    new, old = target.with_name(".kamery_nvr.nowa"), target.with_name(".kamery_nvr.stara")
    try:
        for x in (new, old):
            shutil.rmtree(x, ignore_errors=True)
        target.parent.mkdir(exist_ok=True)
        shutil.copytree(source, new)
        if target.exists():
            target.rename(old)
        new.rename(target)
        shutil.rmtree(old, ignore_errors=True)
    except OSError as e:
        log.warning("Nie udało się wgrać integracji: %s", e)
        if old.exists() and not target.exists():
            old.rename(target)
        return False
    log.info("Wgrano integrację %s. Uruchom Home Assistant ponownie.", ".".join(map(str, number(target))))
    return True


def night(wanted, home=Path("/homeassistant")):
    """Znak dla integracji, że po aktualizacji może sama uruchomić Home Assistant ponownie w nocy."""
    mark = home / "custom_components" / "kamery_nvr" / ".restart_w_nocy"
    try:
        if wanted and mark.parent.is_dir():
            mark.touch()
        else:
            mark.unlink(missing_ok=True)
    except OSError as e:
        log.warning("Nie udało się zapisać zgody na nocny restart: %s", e)


async def announce(url, key, restart):
    """Podaje Home Assistant adres rejestratora, a po wgraniu integracji prosi o ponowne uruchomienie."""
    token = os.environ.get("SUPERVISOR_TOKEN")
    if not token:
        return
    async with aiohttp.ClientSession(headers={"Authorization": f"Bearer {token}"}, timeout=aiohttp.ClientTimeout(total=15)) as s:
        jobs = [("discovery", {"service": "kamery_nvr", "config": {"url": url, **({"token": key} if key else {})}})] if url else []
        if restart:
            jobs.append(("core/api/services/persistent_notification/create", {"notification_id": "kamery_nvr", "title": "Kamery NVR", "message":
                         "Integracja z czujnikami i kartami jest wgrana. Uruchom Home Assistant ponownie: [Naprawy](/config/repairs) albo Ustawienia → System, przycisk zasilania. Po pierwszej instalacji otwórz potem [Urządzenia i usługi](/config/integrations) i w „Wykryte” przy „Kamery NVR” naciśnij Utwórz."}))
        for path, body in jobs:
            try:
                async with s.post(f"{os.environ.get('SUPERVISOR_URL', 'http://supervisor')}/{path}", json=body) as r:
                    if r.status >= 400:
                        log.warning("Home Assistant nie przyjął zgłoszenia (%s): %s", path.split("/")[0], r.status)
            except OFFLINE:
                log.warning("Home Assistant jeszcze nie odpowiada (%s)", path.split("/")[0])


def main():
    with open("/data/options.json", encoding="utf-8") as f:
        options = json.load(f)
    wanted = options.get("integracja", True)
    restart = wanted and install()
    night(wanted and options.get("restart_w_nocy", False))
    if os.getuid() == 0:  # ustawienia czyta administrator, dalej wystarczy zwykły użytkownik
        os.setgroups([])
        os.setgid(65534)
        os.setuid(65534)

    async def build():
        panel = Panel(address(options.get("adres")), (options.get("klucz") or "").strip())
        app = web.Application(client_max_size=2 ** 26)
        app.on_startup.append(panel.start)
        if wanted:
            async def tell(app):
                app["tell"] = asyncio.create_task(announce(panel.url, panel.key, restart))
            app.on_startup.append(tell)
        app.on_cleanup.append(panel.stop)
        app.router.add_route("*", "/{path:.*}", panel.handle)
        return app

    web.run_app(build(), port=8099, access_log=None, print=None, shutdown_timeout=3)


if __name__ == "__main__":
    main()
