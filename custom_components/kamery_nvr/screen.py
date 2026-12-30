"""Kamera na ekranie: Nest Hub, telewizor z Chromecastem i inne odtwarzacze, które Home Assistant potrafi obsłużyć."""
import voluptuous as vol
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_call_later

from .const import DOMAIN

SCHEMA = vol.Schema({vol.Required("camera"): cv.entity_domain("camera"), vol.Required("screen"): cv.entity_domain("media_player"),
                     vol.Optional("seconds", default=60): vol.All(vol.Coerce(int), vol.Range(0, 3600)), vol.Optional("interrupt", default=False): cv.boolean})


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
        await hass.services.async_call("camera", "play_stream", {"entity_id": camera, "media_player": screen, "format": "hls"}, blocking=True, context=call.context)
        if stop := waiting.pop(screen, None):
            stop()
        if not seconds:
            return

        async def off(_):
            waiting.pop(screen, None)
            try:
                await hass.services.async_call("media_player", "turn_off", {"entity_id": screen}, blocking=True)
            except HomeAssistantError:
                await hass.services.async_call("media_player", "media_stop", {"entity_id": screen})

        waiting[screen] = async_call_later(hass, seconds, off)

    hass.services.async_register(DOMAIN, "show", show, SCHEMA)
