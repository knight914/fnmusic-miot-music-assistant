import importlib.util
from pathlib import Path
import unittest

from aiohttp import ClientSession, web
from aiohttp.test_utils import TestServer

# Test the transport without importing Home Assistant's runtime.
path = Path(__file__).resolve().parents[1] / 'custom_components/xiaomi_speaker_ma_companion/api.py'
spec = importlib.util.spec_from_file_location('companion_api', path)
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


class ContractTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.key = 'ab' * 32
        self.response = web.json_response({'version': 1, 'target_status_available': False})
        self.redirect_hits = 0
        app = web.Application()
        app.router.add_get('/companion/v1/status', self.status)
        app.router.add_get('/redirect', self.redirect)
        self.server = await self.enterAsyncContext(TestServer(app))
        self.session = await self.enterAsyncContext(ClientSession())
        self.origin = str(self.server.make_url('/'))

    async def status(self, request):
        if request.headers.get('Authorization') != f'Bearer {self.key}':
            return web.Response(status=401)
        return self.response

    async def redirect(self, _):
        self.redirect_hits += 1
        return web.Response()

    async def read(self):
        return await api.read_status(self.session, self.origin, self.key)

    async def test_valid_false_still_connects(self):
        self.assertIs(await self.read(), False)

    async def test_invalid_auth(self):
        with self.assertRaises(api.InvalidAuth):
            await api.read_status(self.session, self.origin, 'ff' * 32)

    async def test_redirect_not_followed(self):
        self.response = web.Response(status=302, headers={'Location': '/redirect'})
        with self.assertRaises(api.BridgeError):
            await self.read()
        self.assertEqual(self.redirect_hits, 0)

    async def test_invalid_version_and_oversized_payload(self):
        for data in ({'version': True, 'target_status_available': True}, {'extra': 'x' * 1025}):
            self.response = web.json_response(data)
            with self.assertRaises(api.BridgeError):
                await self.read()

    def test_origin_restrictions(self):
        for origin in ('http://localhost', 'http://10.0.0.1', 'https://u:p@example.com',
                       'https://example.com/path', 'https://example.com/?', 'https://example.com/#'):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                api.endpoint(origin)
        self.assertEqual(str(api.endpoint('https://example.com')), 'https://example.com/companion/v1/status')
