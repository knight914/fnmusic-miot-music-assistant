"""Versioned read-only bridge client."""
import asyncio
import json
import re

from aiohttp import ClientError
from yarl import URL


class BridgeError(Exception):
    """Sanitized bridge failure."""


class InvalidAuth(BridgeError):
    """The bridge rejected the companion key."""


def endpoint(origin):
    """Accept an HTTPS origin or literal IPv4 loopback HTTP."""
    try:
        url = URL(origin)
        if (
            not url.host or url.raw_user is not None or url.raw_password is not None
            or url.path != '/' or '?' in origin or '#' in origin
            or url.port == 0 or not (
                url.scheme == 'https' or (url.scheme == 'http' and url.host == '127.0.0.1')
            )
        ):
            raise ValueError
        return url.origin().with_path('/companion/v1/status')
    except (ValueError, TypeError):
        raise ValueError('invalid_origin') from None


def valid_secret(secret):
    return re.fullmatch(r'[a-f0-9]{64}', secret) is not None


async def read_status(session, origin, secret):
    """Return only a boolean, never response content or credential details."""
    try:
        async with asyncio.timeout(8):
            async with session.get(
                endpoint(origin), headers={'Authorization': f'Bearer {secret}'},
                allow_redirects=False,
            ) as response:
                if response.status == 401:
                    raise InvalidAuth('invalid_auth')
                if response.status != 200 or response.content_type != 'application/json':
                    raise BridgeError('invalid_response')
                raw = await response.content.readexactly(1025)
                # readexactly only returns normally when the payload is oversized.
                raise BridgeError('invalid_response')
    except asyncio.IncompleteReadError as err:
        raw = err.partial
    except (TimeoutError, ClientError, ValueError):
        raise BridgeError('cannot_connect') from None
    try:
        payload = json.loads(raw)
        if (isinstance(payload, dict) and set(payload) == {'version', 'target_status_available'}
                and type(payload['version']) is int and payload['version'] == 1
                and type(payload['target_status_available']) is bool):
            return payload['target_status_available']
    except (ValueError, RecursionError):
        pass
    raise BridgeError('invalid_response')
