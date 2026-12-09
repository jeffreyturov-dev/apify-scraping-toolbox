import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const run = (args, env = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

test('help and version work without a token', () => {
  const help = run(['--help'], { APIFY_TOKEN: '' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /Google Maps|maps <query>/);
  assert.match(help.stdout, /No usage telemetry/);
  const version = run(['--version'], { APIFY_TOKEN: '' });
  assert.equal(version.status, 0);
  assert.equal(JSON.parse(version.stdout).version, '1.0.0');
});

test('invalid JSON fails before authentication or a billable request', () => {
  const result = run(['run', 'google-maps-scraper', '--input', '{broken'], { APIFY_TOKEN: '' });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stderr).code, 'INVALID_JSON_INPUT');
});

test('unknown command is actionable', () => {
  const result = run(['does-not-exist']);
  assert.equal(result.status, 1);
  const error = JSON.parse(result.stderr);
  assert.equal(error.code, 'UNKNOWN_COMMAND');
  assert.match(error.howToFix, /--help/);
});
