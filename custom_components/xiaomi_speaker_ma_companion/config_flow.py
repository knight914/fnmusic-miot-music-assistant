"""Configure a companion against a running standalone bridge."""
import probatio as vol

from homeassistant import config_entries
from homeassistant.helpers import selector
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from . import DOMAIN
from .api import BridgeError, InvalidAuth, endpoint, read_status, valid_secret


class CompanionConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Configure one entry per bridge origin."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            try:
                origin = str(endpoint(user_input['origin'].strip()).origin())
            except ValueError:
                errors['origin'] = 'invalid_origin'
            secret = user_input['secret']
            if not valid_secret(secret):
                errors['secret'] = 'invalid_auth'
            if not errors:
                await self.async_set_unique_id(origin)
                self._abort_if_unique_id_configured()
                try:
                    await read_status(async_get_clientsession(self.hass), origin, secret)
                except InvalidAuth:
                    errors['secret'] = 'invalid_auth'
                except BridgeError:
                    errors['base'] = 'cannot_connect'
                else:
                    return self.async_create_entry(
                        title='Xiaomi Speaker MA Companion', data={'origin': origin, 'secret': secret}
                    )
        return self.async_show_form(step_id='user', errors=errors, data_schema=vol.Schema({
            vol.Required('origin'): selector.TextSelector(),
            vol.Required('secret'): selector.TextSelector(
                selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
            ),
        }))
