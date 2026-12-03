import { timingSafeEqual } from 'node:crypto';

export function createCompanion(secret, hostToken) {
  if (!secret) return () => false;
  if (!/^[a-f0-9]{64}$/.test(secret) || secret === hostToken) {
    throw Error('independent_companion_secret_required');
  }
  const expected = Buffer.from(`Bearer ${secret}`);
  return async (req, res, status) => {
    if (req.url !== '/companion/v1/status') return false;
    const send = (code, payload) => {
      res.writeHead(code, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      res.end(JSON.stringify(payload));
      return true;
    };
    const value = Buffer.from(req.headers.authorization || '');
    if (value.length !== expected.length || !timingSafeEqual(value, expected)) {
      return send(401, {error: 'unauthorized'});
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(405, {error: 'method_not_allowed'});
    }
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0) {
      return send(400, {error: 'body_not_allowed'});
    }
    try {
      const result = await status();
      return send(200, {version: 1, target_status_available: result.statusCode === 200});
    } catch {
      return send(200, {version: 1, target_status_available: false});
    }
  };
}
