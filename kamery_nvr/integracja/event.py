from homeassistant.components.event import EventEntity
from homeassistant.core import callback

from .entity import LinePart, follow, lines


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: [Crossed(c, cam, x) for x in lines(c, cam)])


class Crossed(LinePart, EventEntity):
    """Przekroczenie linii: zdarzenie, na którym można oprzeć automatyzację."""
    _attr_icon = "mdi:boom-gate-arrow-up-outline"

    def __init__(self, coordinator, cam, line):
        super().__init__(coordinator, cam, line, "crossed")
        self._attr_name = line["name"]
        self._attr_event_types = list(dict.fromkeys([line["into"], line["back"]]))
        self.last = (line["last"] or {}).get("at", 0)

    @callback
    def _handle_coordinator_update(self):
        line = self.now
        if line:
            self._attr_event_types = list(dict.fromkeys([line["into"], line["back"]]))
            if (last := line["last"]) and last["at"] > self.last:
                self.last = last["at"]
                self._trigger_event(last["name"], {"direction": last["way"], "object": last["label"], "at": last["at"]})
        super()._handle_coordinator_update()
