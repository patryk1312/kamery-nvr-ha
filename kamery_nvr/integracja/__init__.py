"""Kamery NVR: szybki podgląd, zdarzenia i nagrania z własnego rejestratora."""
import asyncio
import hashlib
import logging
import re
from datetime import timedelta
from functools import partial
from pathlib import Path

import aiohttp
from aiohttp import web
from homeassistant.components import panel_custom
from homeassistant.components.frontend import add_extra_js_url, async_remove_panel
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.const import EVENT_PANELS_UPDATED
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.aiohttp_client import async_create_clientsession, async_get_clientsession
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.hassio import is_hassio
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import ALLOWED, Nvr, Refused
from .app import App, Enter, Rights, Sound
from .const import DOMAIN, PLATFORMS
from .repairs import check
from .screen import async_setup as setup_screen

log = logging.getLogger(__name__)
PANEL = "kamery-nvr"
CALM, HURRY = timedelta(seconds=60), timedelta(seconds=5)  # odpytywanie, gdy połączenie działa i gdy nie


def fingerprint(www):
    """Adres plików zależy od ich treści: przeglądarka trzyma je w pamięci, a po aktualizacji bierze nowe."""
    return hashlib.sha256(b"".join(f.read_bytes() for f in sorted(www.glob("*.js")))).hexdigest()[:12]


async def resource(hass, url=None):
    """Dopisuje karty do zasobów pulpitów. Przeglądarka pobiera ich listę na bieżąco, a sama strona Home Assistant bywa zapamiętana sprzed instalacji.
    Bez url: usuwa wpis."""
    try:
        box = hass.data["lovelace"].resources
        if not hasattr(box, "async_create_item"):  # zasoby w pliku YAML: zostaje wczytywanie razem ze stroną
            return
        await box.async_get_info()  # wczytuje listę z dysku
        mine = [x for x in box.async_items() if re.fullmatch(r"/kamery_nvr/\w+/card\.js", x["url"])]
        for x in mine[1:] if url else mine:
            await box.async_delete_item(x["id"])
        if url and not mine:
            await box.async_create_item({"res_type": "module", "url": url})
        elif url and mine[0]["url"] != url:
            await box.async_update_item(mine[0]["id"], {"url": url})
    except Exception as e:  # noqa: BLE001 - karty wczytają się też inną drogą, więc to nie może zatrzymać integracji
        log.warning("Nie udało się dopisać kart do zasobów pulpitu: %s", e)


async def async_setup_entry(hass, entry):
    # Rejestrator ma własny certyfikat w sieci lokalnej, więc nie da się go sprawdzić.
    nvr = Nvr(async_get_clientsession(hass, verify_ssl=False), entry.data["url"], entry.data["token"])

    def cameras(status):
        return {c["id"]: c for c in status["cameras"] if c["enabled"]}

    async def refresh():
        try:
            return cameras(await nvr.status())
        except Refused as e:
            raise ConfigEntryAuthFailed("Rejestrator odrzucił klucz dostępu") from e
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError) as e:
            raise UpdateFailed(f"Brak połączenia z rejestratorem: {e}") from e

    coordinator = DataUpdateCoordinator(hass, log, config_entry=entry, name=DOMAIN, update_method=refresh, update_interval=CALM)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    coordinator.nvr = nvr
    if not hass.data.get(DOMAIN):  # adresy rejestruje się raz na uruchomienie Home Assistant
        hass.data[DOMAIN] = {}
        www = Path(__file__).parent / "www"
        base = hass.data[DOMAIN]["base"] = f"/kamery_nvr/{await hass.async_add_executor_job(fingerprint, www)}"
        await hass.http.async_register_static_paths([StaticPathConfig(base, str(www), True)])
        hass.http.register_view(Sound(hass.data[DOMAIN]))
        hass.http.register_view(Rights(hass.data[DOMAIN]))
        hass.http.register_view(Proxy(hass.data[DOMAIN]))
        hass.http.register_view(Live(hass.data[DOMAIN]))
        hass.http.register_view(Enter(hass.data[DOMAIN]))
        hass.http.register_view(App(hass.data[DOMAIN]))
        add_extra_js_url(hass, f"{base}/card.js")
        setup_screen(hass)
    hass.data[DOMAIN]["nvr"] = nvr
    # Osobne połączenie bez pamięci ciasteczek: sesje różnych osób nie mogą się wymieszać.
    # Home Assistant zamyka je przy każdym ponownym wczytaniu integracji, więc zawsze trzeba nowego.
    hass.data[DOMAIN]["web"] = async_create_clientsession(hass, verify_ssl=False, cookie_jar=aiohttp.DummyCookieJar())
    await resource(hass, f"{hass.data[DOMAIN]['base']}/card.js")
    shown = None

    async def menu(_=None):
        """„Kamery” w bocznym menu tylko tam, gdzie nie ma aplikacji (instalacja bez Supervisora). Adres działa zawsze, bo prowadzą do niego karty."""
        nonlocal shown
        wanted = not is_hassio(hass) and not any(path.endswith("_kamery_nvr") for path in hass.data.get("frontend_panels", {}))
        if wanted == shown:
            return
        shown = wanted
        async_remove_panel(hass, PANEL, warn_if_unknown=False)
        await panel_custom.async_register_panel(hass, webcomponent_name="kamery-nvr-panel", frontend_url_path=PANEL, sidebar_title="Kamery" if wanted else None,
                                                sidebar_icon="mdi:cctv" if wanted else None, module_url=f"{hass.data[DOMAIN]['base']}/panel.js", embed_iframe=False, require_admin=False)

    await menu()
    await check(hass)
    entry.async_on_unload(async_track_time_interval(hass, partial(check, hass), timedelta(minutes=1)))
    entry.async_on_unload(hass.bus.async_listen(EVENT_PANELS_UPDATED, menu))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    async def listen():
        while True:
            try:
                await nvr.follow(lambda s: (setattr(coordinator, "update_interval", CALM), coordinator.async_set_updated_data(cameras(s))))
            except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError) as e:
                log.debug("Połączenie z rejestratorem przerwane: %s", e)
            coordinator.update_interval = HURRY
            await coordinator.async_refresh()  # od razu widać, czy rejestrator działa i czy klucz jest dobry
            await asyncio.sleep(3)

    entry.async_create_background_task(hass, listen(), "kamery_nvr stan kamer")
    return True


async def async_unload_entry(hass, entry):
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        hass.data[DOMAIN].pop("nvr", None)
        async_remove_panel(hass, PANEL, warn_if_unknown=False)
    return ok


async def async_remove_entry(hass, entry):
    await resource(hass)


class Proxy(HomeAssistantView):
    """Zdjęcia, zdarzenia i nagrania dla karty. Klucz do rejestratora zostaje na serwerze."""
    url = "/api/kamery_nvr/get/{path:.+}"
    name = "api:kamery_nvr:get"

    def __init__(self, box):
        self.box = box

    async def get(self, request, path):
        nvr = self.box.get("nvr")
        if not nvr or not ALLOWED.fullmatch(path):
            return web.Response(status=404)
        query = {k: v for k, v in request.query.items() if k != "authSig"}
        headers = {"Range": request.headers["Range"]} if "Range" in request.headers else {}
        try:
            async with nvr.get(path, params=query, headers=headers, timeout=aiohttp.ClientTimeout(total=None, connect=10, sock_read=30)) as r:
                if r.status == 401:
                    return web.Response(status=502)
                keep = {k: r.headers[k] for k in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Cache-Control") if k in r.headers}
                out = web.StreamResponse(status=r.status, headers=keep)
                await out.prepare(request)
                async for part in r.content.iter_chunked(65536):
                    await out.write(part)
                await out.write_eof()
                return out
        except (aiohttp.ClientConnectorError, asyncio.TimeoutError):
            return web.Response(status=502)


class Live(HomeAssistantView):
    """Obraz na żywo ze wszystkich kamer jednym połączeniem."""
    url = "/api/kamery_nvr/live"
    name = "api:kamery_nvr:live"

    def __init__(self, box):
        self.box = box

    async def get(self, request):
        nvr = self.box.get("nvr")
        if not nvr:
            return web.Response(status=404)
        try:
            up = await nvr.socket()
        except (aiohttp.ClientError, asyncio.TimeoutError):
            return web.Response(status=502)
        down = web.WebSocketResponse(heartbeat=30, max_msg_size=4096, compress=False)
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
