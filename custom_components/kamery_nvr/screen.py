"""Kamera na ekranie: Nest Hub, telewizor z Chromecastem i inne odtwarzacze, które Home Assistant potrafi obsłużyć."""
import asyncio
import logging

import voluptuous as vol
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later

from .const import DOMAIN

log = logging.getLogger(__name__)
SCHEMA = vol.Schema({vol.Required("camera"): cv.entity_domain("camera"), vol.Required("screen"): cv.entity_domain("media_player"),
                     vol.Optional("seconds", default=60): vol.All(vol.Coerce(int), vol.Range(0, 3600)), vol.Optional("interrupt", default=False): cv.boolean})


async def _quick(hass, camera, screen, context):
    """Obraz prosto z rejestratora: rusza szybciej niż przez Home Assistant. False: ekran go nie odtworzył."""
    seen, nvr = er.async_get(hass).async_get(camera), hass.data[DOMAIN].get("nvr")
    if not seen or seen.platform != DOMAIN or not nvr:
        return False
    cam = seen.unique_id.removeprefix(f"{seen.config_entry_id}_").removesuffix("_camera")
    if not (url := nvr.screen(cam)):
        return False
    try:
        await hass.services.async_call("media_player", "play_media", {"entity_id": screen, "media_content_id": url, "media_content_type": "application/x-mpegurl",
                                       "extra": {"stream_type": "LIVE", "title": seen.name or seen.original_name or hass.states.get(camera).name}}, blocking=True, context=context)
    except HomeAssistantError as e:
        log.debug("Szybki obraz: %s", e)
        return False
    for _ in range(24):  # do 12 s
        await asyncio.sleep(0.5)
        state = hass.states.get(screen)
        if state and state.state in ("playing", "paused") and state.attributes.get("media_content_id", url) == url:
            return True
    log.warning("%s nie odtworzył obrazu prosto z rejestratora, próbuję przez Home Assistant", screen)
    return False


@callback
def async_setup(hass):
    """Rejestruje akcję raz na uruchomienie. waiting: ekrany, na których teraz stoi nasz obraz, i ich wyłączniki."""
    waiting = {}

    async def show(call):
        camera, screen, seconds = call.data["camera"], call.data["screen"], call.data["seconds"]
        state = hass.states.get(screen)
        if not state or state.state == "unavailable":
            raise ServiceValidationError(f"Ekran {screen} jest niedostępny")
        if screen not in waiting and state.state in ("playing", "buffering") and not call.data["interrupt"]:
            return  # ktoś słucha muzyki albo ogląda film
        async def off(_):
            waiting.pop(screen, None)
            try:
                await hass.services.async_call("media_player", "turn_off", {"entity_id": screen}, blocking=True)
            except HomeAssistantError:
                await hass.services.async_call("media_player", "media_stop", {"entity_id": screen})

        if ours := waiting.get(screen):
            ours()  # stary wyłącznik nie może zgasić nowego obrazu
        waiting[screen] = lambda: None
        shown = False
        try:
            if not await _quick(hass, camera, screen, call.context):
                await hass.services.async_call("camera", "play_stream", {"entity_id": camera, "media_player": screen, "format": "hls"}, blocking=True, context=call.context)
            shown = True
        finally:
            waiting.pop(screen, lambda: None)()
            if shown and seconds or not shown and ours:
                waiting[screen] = async_call_later(hass, seconds, off)

    hass.services.async_register(DOMAIN, "show", show, SCHEMA)
