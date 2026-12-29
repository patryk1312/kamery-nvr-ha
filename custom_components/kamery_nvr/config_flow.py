import asyncio
from urllib.parse import urlsplit

import aiohttp
import voluptuous as vol
from homeassistant.config_entries import ConfigFlow
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import Nvr, Refused
from .const import DOMAIN


class Flow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def _check(self, data):
        parts = urlsplit(data["url"])
        if parts.scheme not in ("http", "https") or not parts.hostname:
            return "invalid_url"
        try:
            await Nvr(async_get_clientsession(self.hass, verify_ssl=False), data["url"], data["token"]).status()
        except Refused:
            return "invalid_auth"
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return "cannot_connect"
        return None

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input:
            data = {"url": user_input["url"].strip().rstrip("/"), "token": user_input["token"].strip()}
            if error := await self._check(data):
                errors["base"] = error
            elif self.source == "reauth":
                return self.async_update_reload_and_abort(self._get_reauth_entry(), data=data)
            elif self.source == "reconfigure":
                return self.async_update_reload_and_abort(self._get_reconfigure_entry(), data=data)
            else:
                return self.async_create_entry(title="Kamery NVR", data=data)
        old = user_input or (self._get_reauth_entry().data if self.source == "reauth" else self._get_reconfigure_entry().data if self.source == "reconfigure" else {})
        return self.async_show_form(step_id="user", errors=errors, data_schema=vol.Schema({
            vol.Required("url", default=old.get("url", "http://")): str, vol.Required("token"): str}))

    async def async_step_reconfigure(self, user_input=None):
        """Nowy adres albo klucz bez usuwania integracji: pulpity i automatyzacje zostają."""
        return await self.async_step_user()

    async def async_step_reauth(self, entry_data):
        return await self.async_step_user()
