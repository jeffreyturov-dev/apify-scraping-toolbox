import test from 'node:test';
import assert from 'node:assert/strict';
import { AdagaToolbox } from '../src/index.js';

const enabled = process.env.ADAGA_INTEGRATION === '1';

test('public Store inventory is readable without a token', { skip: !enabled }, async () => {
  const client = new AdagaToolbox({ token: '' });
  const actors = await client.listPublicActors();
  assert.ok(actors.length >= 20);
  assert.ok(actors.some((actor) => actor.name === 'google-maps-scraper'));
  assert.ok(actors.some((actor) => actor.name === 'ai-brand-visibility-tracker'));
});

test('an existing run can be read and its dataset fetched without a new run', { skip: !enabled || !process.env.APIFY_TOKEN || !process.env.ADAGA_TEST_RUN_ID }, async () => {
  const client = new AdagaToolbox({ token: process.env.APIFY_TOKEN });
  const run = await client.run(process.env.ADAGA_TEST_RUN_ID).get();
  assert.equal(run.id, process.env.ADAGA_TEST_RUN_ID);
  assert.equal(run.status, 'SUCCEEDED');
  const items = await client.run(run.id).items({ limit: 2 });
  assert.ok(Array.isArray(items));
});
