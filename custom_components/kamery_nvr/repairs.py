"""Przycisk „Uruchom ponownie” w Ustawieniach, gdy aplikacja wgrała nowszą integrację. Na życzenie restart sam w nocy."""
import json
import logging
from pathlib import Path

from homeassistant.components.repairs import ConfirmRepairFlow
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import issue_registry as ir
from homeassistant.util import dt

from .const import DOMAIN, VERSION

log = logging.getLogger(__name__)
ISSUE = "restart"
NIGHT = ".restart_w_nocy"  # zakłada go aplikacja, gdy ta opcja jest włączona
HOUR = 3


def _on_disk():
    try:
        return json.loads(Path(__file__).with_name("manifest.json").read_text(encoding="utf-8"))["version"]
    except (OSError, ValueError, KeyError):  # właśnie trwa podmiana plików
        return VERSION


def _first_try(version):
    """Jedna próba na wersję, zapisana na dysku, żeby Home Assistant nigdy nie uruchamiał się w kółko."""
    mark = Path(__file__).with_name(NIGHT)
    try:
        if mark.read_text() == version:
            return False
        mark.write_text(version)
        return True
    except OSError:  # opcja wyłączona
        return False


async def check(hass, _=None):
    now = await hass.async_add_executor_job(_on_disk)
    if now == VERSION:
        ir.async_delete_issue(hass, DOMAIN, ISSUE)
    else:
        if hass.is_running and dt.now().hour == HOUR and await hass.async_add_executor_job(_first_try, now):
            log.warning("Nocny restart Home Assistant po aktualizacji Kamer NVR do %s", now)
            try:
                await hass.services.async_call("homeassistant", "restart", blocking=True)
            except HomeAssistantError as e:  # błąd w konfiguracji: zostaje przycisk
                log.error("Restart się nie udał: %s", e)
        ir.async_create_issue(hass, DOMAIN, ISSUE, is_fixable=True, severity=ir.IssueSeverity.WARNING, translation_key=ISSUE, translation_placeholders={"version": now})


class Restart(ConfirmRepairFlow):
    async def async_step_confirm(self, user_input=None):
        if user_input is not None:
            await self.hass.services.async_call("homeassistant", "restart", blocking=True)
            return self.async_create_entry(data={})
        return self.async_show_form(step_id="confirm")


async def async_create_fix_flow(hass, issue_id, data):
    return Restart()
