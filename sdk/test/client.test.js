import test from 'node:test';
import assert from 'node:assert/strict';
import { AdagaToolbox, AdagaError } from '../src/index.js';

const run = { id: 'run123', status: 'SUCCEEDED', defaultDatasetId: 'dataset123' };

function mockFetch(routes) {
  const calls = [];
  return { calls, fetch: async (url, options = {}) => {
    const href = String(url);
    calls.push({ href, options });
    for (const [pattern, value] of Object.entries(routes)) {
      if (href.includes(pattern)) {
        const body = typeof value === 'function' ? value(href, options) : value;
        return new Response(JSON.stringify({ data: body }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    }
    return new Response(JSON.stringify({ error: { message: 'not found', type: 'not-found' } }), { status: 404 });
  } };
}

test('Maps convenience method preserves budget and explicit result limit', async () => {
  const mock = mockFetch({ '/runs?': run, '/actor-runs/run123': run, '/datasets/dataset123/items': [{ name: 'Café' }] });
  const client = new AdagaToolbox({ token: 'secret', fetch: mock.fetch });
  const items = await client.maps.search('cafés in Lyon', { maxResults: 2 }, { maxTotalChargeUsd: 1.25 });
  assert.equal(items[0].name, 'Café');
  const start = mock.calls[0];
  const payload = JSON.parse(start.options.body);
  assert.equal(payload.maxResults, 2);
  assert.equal(payload.maxCrawledPlacesPerSearch, 2);
  assert.equal(new URL(start.href).searchParams.get('maxTotalChargeUsd'), '1.25');
  assert.equal(start.options.headers.Authorization, 'Bearer secret');
});

test('visibility validates required inputs before creating a billable run', async () => {
  const client = new AdagaToolbox({ token: 'secret', fetch: async () => { throw new Error('must not fetch'); } });
  await assert.rejects(() => client.visibility.track({ brand: '', domain: '', queries: [] }), (error) => error.code === 'INVALID_VISIBILITY_INPUT');
});

test('RunHandle reads failed status even without a dataset', async () => {
  const mock = mockFetch({ '/actor-runs/run123': { id: 'run123', status: 'FAILED' } });
  const client = new AdagaToolbox({ token: 'secret', fetch: mock.fetch });
  assert.equal((await client.run('run123').get()).status, 'FAILED');
});

test('iterateItems paginates without duplicating records', async () => {
  let call = 0;
  const mock = mockFetch({
    '/actor-runs/run123': run,
    '/datasets/dataset123/items': (href) => {
      call += 1;
      const offset = Number(new URL(href).searchParams.get('offset'));
      return offset === 0 ? [{ n: 1 }, { n: 2 }] : offset === 2 ? [{ n: 3 }] : [];
    },
  });
  const client = new AdagaToolbox({ token: 'secret', fetch: mock.fetch });
  const values = [];
  for await (const item of client.run('run123').iterateItems({ pageSize: 2 })) values.push(item.n);
  assert.deepEqual(values, [1, 2, 3]);
  assert.ok(call >= 2);
});

test('missing token produces an actionable error and no request', async () => {
  const client = new AdagaToolbox({ token: '', fetch: async () => { throw new Error('must not fetch'); } });
  await assert.rejects(() => client.me(), (error) => error instanceof AdagaError && error.code === 'MISSING_TOKEN' && error.howToFix.includes('APIFY_TOKEN'));
});

test('HTTP errors do not expose the token', async () => {
  const client = new AdagaToolbox({ token: 'very-secret-token', retries: 0, fetch: async () => new Response(JSON.stringify({ error: { message: 'invalid token', type: 'authentication' } }), { status: 401 }) });
  await assert.rejects(() => client.me(), (error) => {
    assert.equal(error.status, 401);
    assert.ok(!JSON.stringify(error.toJSON()).includes('very-secret-token'));
    return true;
  });
});
