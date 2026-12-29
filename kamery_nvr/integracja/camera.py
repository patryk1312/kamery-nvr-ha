from homeassistant.components.camera import Camera

from .entity import CameraPart, follow


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: [Picture(c, cam)])


class Picture(CameraPart, Camera):
    _attr_name = None

    def __init__(self, coordinator, cam):
        CameraPart.__init__(self, coordinator, cam, "camera")
        Camera.__init__(self)

    @property
    def is_recording(self):
        return bool(self.info and self.info["recording"])

    async def async_camera_image(self, width=None, height=None):
        return await self.coordinator.nvr.picture(self.cam)
