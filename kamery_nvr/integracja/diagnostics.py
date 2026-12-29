"""Plik do sprawdzania problemów, bez klucza dostępu."""
from .const import VERSION


async def async_get_config_entry_diagnostics(hass, entry):
    c = entry.runtime_data
    return {"wersja": VERSION, "adres": entry.data["url"], "polaczony": c.last_update_success, "blad": str(c.last_exception or ""), "pelny_klucz": await c.nvr.full() if c.last_update_success else None,
            "kamery": [{k: v.get(k) for k in ("id", "online", "recording", "codecs", "fps")} for v in (c.data or {}).values()]}
