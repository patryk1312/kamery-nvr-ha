from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN


class CameraPart(CoordinatorEntity):
    """Część jednej kamery w Home Assistant."""
    _attr_has_entity_name = True

    def __init__(self, coordinator, cam, part):
        super().__init__(coordinator)
        self.cam = cam
        self._attr_unique_id = f"{coordinator.config_entry.entry_id}_{cam}_{part}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, cam)}, name=coordinator.data[cam]["name"], manufacturer="Kamery NVR")

    @property
    def info(self):
        return (self.coordinator.data or {}).get(self.cam)

    @property
    def available(self):
        return super().available and bool(self.info and self.info["online"])


class LinePart(CameraPart):
    """Część jednej linii, którą narysowano na obrazie kamery."""

    def __init__(self, coordinator, cam, line, part):
        super().__init__(coordinator, cam, f"line_{line['id']}_{part}")
        self.line = line["id"]

    @property
    def now(self):
        return next((x for x in (self.info or {}).get("lines", []) if x["id"] == self.line), None)

    @property
    def available(self):
        return super().available and self.now is not None


def lines(coordinator, cam):
    return coordinator.data[cam].get("lines", [])


def follow(entry, add, make):
    """Dodaje encje także dla kamer i linii, które pojawią się później."""
    coordinator, known, shape = entry.runtime_data, set(), {}

    def check():
        new = []
        for cam in sorted(coordinator.data or {}):
            now = (coordinator.data[cam].get("plates"), [(x["id"], x["name"], x["into"], x["back"], x["ways"]) for x in lines(coordinator, cam)],
                   [(x["id"], x["name"]) for x in coordinator.data[cam].get("spots", [])], bool(coordinator.data[cam].get("sounds")))
            if shape.get(cam) != now:
                shape[cam] = now
                new += [e for e in make(coordinator, cam) if e.unique_id not in known]
        known.update(e.unique_id for e in new)
        if new:
            add(new)

    check()
    entry.async_on_unload(coordinator.async_add_listener(check))
