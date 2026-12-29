from datetime import datetime, timezone

from homeassistant.components.sensor import SensorEntity, SensorStateClass

from .entity import CameraPart, LinePart, follow, lines


ICONS = {"gate": ("mdi:gate", "mdi:gate-open"), "garage": ("mdi:garage", "mdi:garage-open"), "parking": ("mdi:car-off", "mdi:car")}  # stan pierwszy i drugi


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: ([LastCar(c, cam)] if c.data[cam].get("plates") else []) +
           [Today(c, cam, x, way) for x in lines(c, cam) for way in ("in", "out") if x["ways"] in ("both", way)] +
           [Place(c, cam, x) for x in c.data[cam].get("spots", [])] + ([Heard(c, cam)] if c.data[cam].get("sounds") else []))


class LastCar(CameraPart, SensorEntity):
    """Ostatnie auto z odczytaną tablicą: nazwa z listy znanych aut albo numer."""
    _attr_translation_key = "car"
    _attr_icon = "mdi:car"

    def __init__(self, coordinator, cam):
        super().__init__(coordinator, cam, "car")

    @property
    def _car(self):
        return (self.info or {}).get("car") or {}

    @property
    def native_value(self):
        return self._car.get("name") or self._car.get("plate")

    @property
    def extra_state_attributes(self):
        c = self._car
        return {"plate": c["plate"], "known": bool(c["name"]), "seen": datetime.fromtimestamp(c["at"], timezone.utc).isoformat()} if c else {}


class Today(LinePart, SensorEntity):
    """Ile razy dziś przekroczono linię w jednym kierunku."""
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_icon = "mdi:counter"

    def __init__(self, coordinator, cam, line, way):
        super().__init__(coordinator, cam, line, way)
        self.way = way
        self._attr_name = f"{line['name']}: {line['into' if way == 'in' else 'back']}"

    @property
    def native_value(self):
        return self.now[self.way] if self.now else None


class Place(CameraPart, SensorEntity):
    """Stan miejsca, którego program nauczył się z przykładów, na przykład brama otwarta."""

    def __init__(self, coordinator, cam, spot):
        super().__init__(coordinator, cam, f"spot_{spot['id']}")
        self.spot = spot["id"]
        self._attr_name = spot["name"]

    @property
    def now(self):
        return next((x for x in (self.info or {}).get("spots", []) if x["id"] == self.spot), None)

    @property
    def available(self):
        return super().available and bool(self.now and self.now["state"])

    @property
    def native_value(self):
        return self.now["state"] if self.now else None

    @property
    def icon(self):
        s = self.now or {}
        first, second = ICONS.get(s.get("kind"), ICONS["gate"])
        return second if s.get("state") and s["state"] == s["states"][-1] else first

    @property
    def extra_state_attributes(self):
        s = self.now
        return {"since": datetime.fromtimestamp(s["since"], timezone.utc).isoformat(), "sure": s["sure"]} if s and s["since"] else {}


class Heard(CameraPart, SensorEntity):
    """Ostatni rozpoznany dźwięk."""
    _attr_translation_key = "sound"
    _attr_icon = "mdi:ear-hearing"

    def __init__(self, coordinator, cam):
        super().__init__(coordinator, cam, "sound")

    @property
    def native_value(self):
        return ((self.info or {}).get("sound") or {}).get("name")

    @property
    def extra_state_attributes(self):
        s = (self.info or {}).get("sound")
        return {"seen": datetime.fromtimestamp(s["at"], timezone.utc).isoformat()} if s else {}
