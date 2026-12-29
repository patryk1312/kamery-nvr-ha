from datetime import datetime, timezone

from homeassistant.components.image import ImageEntity

from .entity import CameraPart, follow


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: [LastEvent(hass, c, cam)])


class LastEvent(CameraPart, ImageEntity):
    """Zdjęcie z ostatniego zdarzenia, np. do powiadomienia z automatyzacji."""
    _attr_translation_key = "last_event"

    def __init__(self, hass, coordinator, cam):
        CameraPart.__init__(self, coordinator, cam, "last_event")
        ImageEntity.__init__(self, hass, verify_ssl=False)
        self.key = None
        self._mark()

    @property
    def available(self):
        return self.info is not None and self.coordinator.last_update_success

    def _mark(self):
        """Nowe zdarzenie albo lepsze ujęcie: gdy AI coś rozpozna i gdy ruch się skończy."""
        i = self.info
        if i and i["last"] and (key := (i["last"], i["moving"], tuple(i["labels"]))) != self.key:
            self._attr_image_last_updated = datetime.now(timezone.utc) if self.key else datetime.fromtimestamp(i["last"], timezone.utc)
            self.key = key

    def _handle_coordinator_update(self):
        self._mark()
        super()._handle_coordinator_update()

    async def async_image(self):
        return await self.coordinator.nvr.last_picture(self.cam)
