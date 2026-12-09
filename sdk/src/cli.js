#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { AdagaToolbox, AdagaError } from './index.js';

const VERSION = '1.0.0';
const CONFIG_FILE = join(homedir(), '.adaga-toolbox', 'config.json');

function loadConfig() {
  try { return JSON.parse(readFileSync(CONFIG_FILE, 'utf8')); } catch { return {}; }
}

function parseJsonInput(value = '{}') {
  try { return JSON.parse(value.startsWith('@') ? readFileSync(value.slice(1), 'utf8') : value); }
  catch (error) { throw new AdagaError(`Invalid JSON input: ${error.message}`, { code: 'INVALID_JSON_INPUT', howToFix: 'Pass an inline JSON object or @path/to/input.json.' }); }
}

function output(value, { jsonl = false, output: file } = {}) {
  const text = jsonl && Array.isArray(value)
    ? value.map((item) => JSON.stringify(item)).join('\n')
    : JSON.stringify(value, null, 2);
  if (file) {
    writeFileSync(file, `${text}\n`, 'utf8');
    process.stderr.write(`Wrote ${file}\n`);
  } else process.stdout.write(`${text}\n`);
}

function commonOptions(extra = {}) {
  return {
    token: { type: 'string' },
    jsonl: { type: 'boolean', default: false },
    output: { type: 'string' },
    'max-charge': { type: 'string' },
    timeout: { type: 'string', default: '300' },
    ...extra,
  };
}

function parsed(args, extra = {}) {
  return parseArgs({ args, options: commonOptions(extra), allowPositionals: true, strict: true });
}

function clientFor(values, env) {
  return new AdagaToolbox({ token: values.token || env.APIFY_TOKEN || loadConfig().token });
}

function runOptions(values) {
  const maxTotalChargeUsd = values['max-charge'] === undefined ? undefined : Number(values['max-charge']);
  if (maxTotalChargeUsd !== undefined && (!Number.isFinite(maxTotalChargeUsd) || maxTotalChargeUsd <= 0)) {
    throw new AdagaError('--max-charge must be a positive number.', { code: 'INVALID_MAX_CHARGE' });
  }
  return { timeoutSecs: Number(values.timeout), maxTotalChargeUsd };
}

function help() {
  return `Adaga solutions developer toolbox ${VERSION}

Usage:
  adaga-toolbox actors
  adaga-toolbox maps <query> --max-results 10 [--max-charge 2]
  adaga-toolbox visibility --brand <name> --domain <domain> --query <question> [--query ...]
  adaga-toolbox run <actor-slug> [--input @input.json] [--wait false] [--max-charge 2]
  adaga-toolbox call <actor-slug> [--input @input.json] [--max-charge 2]
  adaga-toolbox status <run-id>
  adaga-toolbox items <run-id> [--limit 100] [--offset 0] [--jsonl]
  adaga-toolbox resume <run-id> [--timeout 300]
  adaga-toolbox mcp-tools
  adaga-toolbox docs
  adaga-toolbox init

Token resolution: --token > APIFY_TOKEN > ~/.adaga-toolbox/config.json.
Prefer APIFY_TOKEN. The token is sent only to api.apify.com. No usage telemetry is collected.
Actor runs consume Apify usage and Actor event charges. Set --max-charge for budget control.
Use resume/status/items with an existing run ID to avoid starting a duplicate run.

Documentation: https://adagasolutions.lu/developers/?utm_source=cli&utm_medium=help&utm_campaign=adaga_toolbox
Support: https://adagasolutions.lu/support/?utm_source=cli&utm_medium=help&utm_campaign=adaga_toolbox`;
}

async function init(env) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const token = (await rl.question('Apify API token (input will be stored with mode 0600): ')).trim();
  rl.close();
  if (!token) throw new AdagaError('No token provided.', { code: 'MISSING_TOKEN' });
  const client = new AdagaToolbox({ token });
  const me = await client.me();
  mkdirSync(join(homedir(), '.adaga-toolbox'), { recursive: true, mode: 0o700 });
  writeFileSync(CONFIG_FILE, `${JSON.stringify({ token }, null, 2)}\n`, { mode: 0o600 });
  chmodSync(CONFIG_FILE, 0o600);
  process.stderr.write(`Authenticated as ${me.username || me.email || 'Apify user'}. Token saved to ${CONFIG_FILE} with mode 0600.\n`);
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const [command, ...args] = argv;
  if (!command || command === '--help' || command === '-h' || command === 'help') { output({ verdict: 'ok', help: help() }); return; }
  if (command === '--version' || command === '-v' || command === 'version') { output({ verdict: 'ok', version: VERSION }); return; }
  if (command === 'init') { await init(env); return; }
  if (command === 'docs') {
    output({ verdict: 'ok', documentation: 'https://adagasolutions.lu/developers/?utm_source=cli&utm_medium=docs&utm_campaign=adaga_toolbox', skills: 'https://adagasolutions.lu/developers/skills/?utm_source=cli&utm_medium=docs&utm_campaign=adaga_toolbox', support: 'https://adagasolutions.lu/support/?utm_source=cli&utm_medium=docs&utm_campaign=adaga_toolbox' });
    return;
  }

  const { values, positionals } = parsed(args, {
    input: { type: 'string', default: '{}' },
    wait: { type: 'string', default: 'true' },
    limit: { type: 'string', default: '100' },
    offset: { type: 'string', default: '0' },
    'max-results': { type: 'string', default: '10' },
    brand: { type: 'string' }, domain: { type: 'string' },
    query: { type: 'string', multiple: true },
  });
  const client = clientFor(values, env);

  if (command === 'actors') {
    const actors = await client.listPublicActors();
    output({ verdict: 'ok', count: actors.length, actors: actors.map((a) => ({ id: a.id, name: a.name, title: a.title, description: a.description, url: `https://apify.com/travelmonitorlab/${a.name}` })) }, values);
    return;
  }
  if (command === 'mcp-tools') {
    const response = await fetch('https://adagasolutions.lu/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) });
    const data = await response.json();
    if (!response.ok || data.error) throw new AdagaError(data.error?.message || `MCP endpoint returned HTTP ${response.status}.`, { status: response.status, code: 'MCP_ERROR' });
    output({ verdict: 'ok', count: data.result?.tools?.length || 0, tools: data.result?.tools || [] }, values);
    return;
  }
  if (command === 'status' || command === 'items' || command === 'resume') {
    const id = positionals[0];
    if (!id) throw new AdagaError(`${command} requires a run ID.`, { code: 'MISSING_RUN_ID' });
    const handle = client.run(id);
    if (command === 'status') {
      const run = await handle.get();
      output({ verdict: 'ok', run: { id: run.id, status: run.status, startedAt: run.startedAt, finishedAt: run.finishedAt, defaultDatasetId: run.defaultDatasetId, usageTotalUsd: run.usageTotalUsd, chargedEventCounts: run.chargedEventCounts } }, values);
    } else if (command === 'items') {
      output(await handle.items({ limit: Number(values.limit), offset: Number(values.offset) }), values);
    } else {
      const run = await handle.wait({ timeoutSecs: Number(values.timeout) });
      output({ verdict: 'ok', resumed: true, run: { id: run.id, status: run.status, defaultDatasetId: run.defaultDatasetId } }, values);
    }
    return;
  }
  if (command === 'run' || command === 'call') {
    const name = positionals[0];
    if (!name) throw new AdagaError(`${command} requires an Actor slug.`, { code: 'MISSING_ACTOR' });
    const options = runOptions(values);
    const result = command === 'call'
      ? await client.actor(name).call(parseJsonInput(values.input), options)
      : await client.actor(name).run(parseJsonInput(values.input), { ...options, wait: values.wait !== 'false', returnHandle: values.wait === 'false' });
    if (result?.id && command === 'run') output({ verdict: 'ok', runId: result.id, resume: `adaga-toolbox resume ${result.id}` }, values);
    else output(result, values);
    return;
  }
  if (command === 'maps') {
    const query = positionals.join(' ').trim();
    const items = await client.maps.search(query, { maxResults: Number(values['max-results']) }, runOptions(values));
    output(items, values);
    return;
  }
  if (command === 'visibility') {
    const items = await client.visibility.track({ brand: values.brand, domain: values.domain, queries: values.query || [] }, runOptions(values));
    output(items, values);
    return;
  }
  throw new AdagaError(`Unknown command: ${command}`, { code: 'UNKNOWN_COMMAND', howToFix: 'Run adaga-toolbox --help.' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    const normalized = error instanceof AdagaError ? error : new AdagaError(error.message, { code: 'CLI_ERROR' });
    process.stderr.write(`${JSON.stringify(normalized.toJSON())}\n`);
    process.exitCode = 1;
  });
}
