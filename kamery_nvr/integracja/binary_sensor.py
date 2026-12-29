from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity

from .entity import CameraPart, follow

KINDS = {"motion": None, "person": {"person"}, "vehicle": {"bicycle", "car", "motorcycle", "bus", "truck"}, "animal": {"cat", "dog", "bird"}}


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: [Seen(c, cam, kind) for kind in KINDS])


class Seen(CameraPart, BinarySensorEntity):
    def __init__(self, coordinator, cam, kind):
        super().__init__(coordinator, cam, kind)
        self.kind = kind
        self._attr_translation_key = kind
        self._attr_device_class = BinarySensorDeviceClass.MOTION if kind == "motion" else BinarySensorDeviceClass.OCCUPANCY

    @property
    def is_on(self):
        i = self.info
        if not i or not i["moving"]:
            return False
        return self.kind == "motion" or bool(KINDS[self.kind] & set(i["labels"]))
