"""Run against installed Home Assistant Core with a fresh config and loopback fixture."""
import asyncio
from importlib.metadata import version
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

from aiohttp import web
from aiohttp.test_utils import TestServer
from homeassistant import loader
from homeassistant.bootstrap import async_from_config_dict
from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component

DOMAIN = 'xiaomi_speaker_ma_companion'
KEY = 'ab' * 32


async def smoke(package):
    with TemporaryDirectory(prefix='companion-core-') as config:
        shutil.copytree(package / 'custom_components', Path(config) / 'custom_components')
        hass = HomeAssistant(config)
        loader.async_setup(hass)
        hass.config.skip_pip = True  # No integration requirements or runtime downloads.
        assert await async_from_config_dict({}, hass) is hass
        assert await async_setup_component(hass, 'binary_sensor', {})
        available = False
        reject = False

        async def status(request):
            if reject or request.headers.get('Authorization') != f'Bearer {KEY}':
                return web.Response(status=401)
            return web.json_response({'version': 1, 'target_status_available': available})

        app = web.Application()
        app.router.add_get('/companion/v1/status', status)
        async with TestServer(app) as server:
            try:
                origin = str(server.make_url('/'))
                flow = hass.config_entries.flow
                form = await flow.async_init(DOMAIN, context={'source': 'user'})
                assert form['type'] == FlowResultType.FORM
                invalid = await flow.async_configure(form['flow_id'], {'origin': origin, 'secret': 'ff' * 32})
                assert invalid['errors'] == {'secret': 'invalid_auth'}
                valid = await flow.async_configure(form['flow_id'], {'origin': origin, 'secret': KEY})
                assert valid['type'] == FlowResultType.CREATE_ENTRY
                await hass.async_block_till_done()
                entity, = hass.states.async_all('binary_sensor')
                assert entity.state == STATE_OFF
                available = True
                await hass.services.async_call('homeassistant', 'update_entity', {'entity_id': entity.entity_id}, blocking=True)
                assert hass.states.get(entity.entity_id).state == STATE_ON
                reject = True
                await hass.services.async_call('homeassistant', 'update_entity', {'entity_id': entity.entity_id}, blocking=True)
                assert hass.states.get(entity.entity_id).state == STATE_UNAVAILABLE
                duplicate = await flow.async_init(DOMAIN, context={'source': 'user'}, data={'origin': origin, 'secret': KEY})
                assert duplicate['type'] == FlowResultType.ABORT and duplicate['reason'] == 'already_configured'
                assert await hass.config_entries.async_unload(valid['result'].entry_id)
                unloaded = hass.states.get(entity.entity_id)
                assert unloaded is None or unloaded.state == STATE_UNAVAILABLE
                await hass.config_entries.async_remove(valid['result'].entry_id)
                await hass.async_block_till_done()
                assert hass.states.get(entity.entity_id) is None
                print(f'Home Assistant {version("homeassistant")}: config flow, entity states, duplicate, unload and removal passed')
            finally:
                await hass.async_stop(force=True)


if __name__ == '__main__':
    asyncio.run(smoke(Path(sys.argv[1]).resolve()))
