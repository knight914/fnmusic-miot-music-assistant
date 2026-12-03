"""Bridge target status diagnostic."""
from datetime import timedelta

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.const import EntityCategory
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import BridgeError, read_status

SCAN_INTERVAL = timedelta(seconds=60)


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([TargetStatus(async_get_clientsession(hass), entry)], True)


class TargetStatus(BinarySensorEntity):
    """Indicate whether the bridge could read its mapped target status."""

    _attr_name = 'Bridge target status available'
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_available = False

    def __init__(self, session, entry):
        self._attr_unique_id = entry.entry_id
        self._session = session
        self._origin = entry.data['origin']
        self._secret = entry.data['secret']

    async def async_update(self):
        try:
            self._attr_is_on = await read_status(self._session, self._origin, self._secret)
        except BridgeError:
            self._attr_available = False
        else:
            self._attr_available = True
