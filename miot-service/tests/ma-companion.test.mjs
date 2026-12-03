import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createCompanion} from '../host/ma-companion.mjs';

const key = 'ab'.repeat(32);

test('companion is opt-in and requires an independent key', () => {
  assert.equal(createCompanion('', 'other')(), false);
  assert.throws(() => createCompanion(key, key));
  assert.throws(() => createCompanion('short', 'other'));
});

test('versioned status authenticates, denies writes and strips upstream data', async t => {
  const route = createCompanion(key, 'other');
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    const handled = await route(req, res, () => {
      calls++;
      if (calls === 3) throw Error('private upstream error');
      return {statusCode: calls === 1 ? 200 : 503, body: 'private upstream data'};
    });
    if (!handled) res.writeHead(401).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = {Authorization: `Bearer ${key}`};
  const url = `${base}/companion/v1/status`;
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, {headers: {Authorization: `Bearer ${'ff'.repeat(32)}`}})).status, 401);
  assert.equal((await fetch(`${base}/account`, {headers})).status, 401);
  assert.equal((await fetch(`${url}?extra=1`, {headers})).status, 401);
  assert.equal((await fetch(url, {method: 'POST', headers})).status, 405);
  assert.equal(calls, 0);
  for (const available of [true, false, false]) {
    const response = await fetch(url, {headers});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {version: 1, target_status_available: available});
  }
});
