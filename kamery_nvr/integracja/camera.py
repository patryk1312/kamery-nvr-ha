from homeassistant.components.camera import Camera, CameraEntityFeature

from .entity import CameraPart, follow


async def async_setup_entry(hass, entry, add):
    follow(entry, add, lambda c, cam: [Picture(c, cam)])


class Picture(CameraPart, Camera):
    _attr_name = None
    _attr_supported_features = CameraEntityFeature.STREAM

    def __init__(self, coordinator, cam):
        CameraPart.__init__(self, coordinator, cam, "camera")
        Camera.__init__(self)

    @property
    def is_recording(self):
        return bool(self.info and self.info["recording"])

    async def stream_source(self):
        return self.coordinator.nvr.stream(self.cam)

    async def async_camera_image(self, width=None, height=None):
        return await self.coordinator.nvr.picture(self.cam)
