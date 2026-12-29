"""Zdarzenia z kamer w „Mediach” Home Assistant: film, a gdy go nie ma, zdjęcie."""
from datetime import datetime

import aiohttp
from homeassistant.components.media_player import MediaClass, MediaType
from homeassistant.components.media_source import BrowseMediaSource, MediaSource, PlayMedia, Unresolvable
from homeassistant.util import dt as dt_util

from .const import DOMAIN

LABELS = {"person": "Osoba", "bicycle": "Rower", "car": "Auto", "motorcycle": "Motocykl", "bus": "Autobus", "truck": "Ciężarówka", "cat": "Kot", "dog": "Pies", "bird": "Ptak"}
ALL = "wszystkie"


async def async_get_media_source(hass):
    return Events(hass)


class Events(MediaSource):
    name = "Kamery NVR"

    def __init__(self, hass):
        super().__init__(DOMAIN)
        self.hass = hass

    async def async_resolve_media(self, item):
        kind, _, eid = item.identifier.rpartition("/")
        if not eid.isdigit() or kind not in ("film", "zdjecie"):
            raise Unresolvable("Nie ma takiego zdarzenia")
        film = kind == "film"
        return PlayMedia(f"/api/{DOMAIN}/get/events/{eid}.{'mp4' if film else 'jpg'}", "video/mp4" if film else "image/jpeg")

    def _folder(self, key, title, children=None):
        return BrowseMediaSource(domain=DOMAIN, identifier=key, media_class=MediaClass.DIRECTORY, media_content_type=MediaType.VIDEO, title=title,
                                 can_play=False, can_expand=True, children=children, children_media_class=MediaClass.DIRECTORY if key is None else MediaClass.VIDEO)

    async def async_browse_media(self, item):
        entries = self.hass.config_entries.async_loaded_entries(DOMAIN)
        if not entries:
            raise Unresolvable("Rejestrator nie jest połączony")
        coordinator = entries[0].runtime_data
        names = {cid: c["name"] for cid, c in (coordinator.data or {}).items()}
        key = item.identifier or None
        if key is None:
            return self._folder(None, self.name, [self._folder(ALL, "Wszystkie kamery"), *(self._folder(i, n) for i, n in names.items())])
        if key != ALL and key not in names:
            raise Unresolvable("Nie ma takiej kamery")
        try:
            async with coordinator.nvr.get("events", params={"limit": 100, "labels": ",".join(LABELS) + ",sound", **({} if key == ALL else {"camera": key})}, timeout=aiohttp.ClientTimeout(total=15)) as r:
                r.raise_for_status()
                found = await r.json()
        except (aiohttp.ClientError, TimeoutError) as e:
            raise Unresolvable("Rejestrator nie odpowiada") from e
        return self._folder(key, "Wszystkie kamery" if key == ALL else names[key], [self._event(e, names, key == ALL) for e in found])

    def _event(self, e, names, where):
        when = datetime.fromtimestamp(e["start"], dt_util.get_default_time_zone())
        what = ", ".join(LABELS.get(x, x) for x in e["labels"]) or "Dźwięk"
        film = bool(e.get("clip"))
        return BrowseMediaSource(domain=DOMAIN, identifier=f"{'film' if film else 'zdjecie'}/{e['id']}", media_class=MediaClass.VIDEO if film else MediaClass.IMAGE,
                                 media_content_type="video/mp4" if film else "image/jpeg", title=f"{when:%d.%m %H:%M} {what}" + (f", {names.get(e['camera'], e['camera'])}" if where else ""),
                                 can_play=True, can_expand=False, thumbnail=f"/api/{DOMAIN}/get/events/{e['id']}/card.jpg")
