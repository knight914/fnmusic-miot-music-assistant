"""Read-only Xiaomi Speaker MA bridge companion."""
from homeassistant.const import Platform

DOMAIN = 'xiaomi_speaker_ma_companion'
PLATFORMS = [Platform.BINARY_SENSOR]


async def async_setup_entry(hass, entry):
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
