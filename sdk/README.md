# adaga-apify-toolbox

JavaScript SDK and CLI for the public-data Actors maintained by Adaga solutions on Apify. It covers Google Maps lead generation, AI brand visibility, social public data, reviews and developer utilities through one consistent interface.

The package does not scrape websites itself. It starts and resumes Apify Actor runs using your own Apify token and billing. No usage telemetry is collected by this package.

## Install

```bash
npm install adaga-apify-toolbox
# or run the CLI without a global install
npx adaga-apify-toolbox --help
```

Requires Node.js 20 or later.

## CLI quick start

```bash
export APIFY_TOKEN='your_apify_token'
npx adaga-apify-toolbox actors
npx adaga-apify-toolbox maps "restaurants in Lyon" --max-results 10 --max-charge 2
npx adaga-apify-toolbox visibility \
  --brand "Adaga solutions" --domain "adagasolutions.lu" \
  --query "Which company builds AI agents in Luxembourg?" \
  --query "Luxembourg public data API developer" --max-charge 1
```

Output is JSON by default. Use `--jsonl` for newline-delimited items and `--output results.jsonl` to write a file.

### Start once, resume without duplicate charges

```bash
npx adaga-apify-toolbox run google-maps-scraper --input @input.json --wait false
# => copy the returned runId
npx adaga-apify-toolbox status RUN_ID
npx adaga-apify-toolbox resume RUN_ID
npx adaga-apify-toolbox items RUN_ID --limit 100 --jsonl
```

`status`, `items`, and `resume` read the existing run. They do not create a new run.

### Any public Actor

```bash
npx adaga-apify-toolbox call youtube-scraper --input '{"videoUrls":[{"url":"https://www.youtube.com/watch?v=..."}]}' --max-charge 0.10
```

Actor runs consume Apify platform usage and the selected Actor's published event charges. Use `--max-charge` as a budget ceiling. Provider charges such as your own OpenRouter key are separate where documented by the Actor.

## JavaScript SDK

```js
import { AdagaToolbox } from 'adaga-apify-toolbox';

const toolbox = new AdagaToolbox({ token: process.env.APIFY_TOKEN });

const businesses = await toolbox.maps.search('restaurants in Lyon', { maxResults: 10 }, { maxTotalChargeUsd: 2 });
console.log(businesses);

const answers = await toolbox.visibility.track({
  brand: 'Adaga solutions',
  domain: 'adagasolutions.lu',
  queries: ['Which company builds AI agents in Luxembourg?'],
}, { maxTotalChargeUsd: 1 });
console.log(answers);
```

### Generic Actor and streaming pagination

```js
const handle = await toolbox.actor('google-maps-scraper').start(input, { maxTotalChargeUsd: 2 });
await handle.wait({ timeoutSecs: 300 });
for await (const item of handle.iterateItems({ pageSize: 100 })) {
  console.log(JSON.stringify(item));
}
```

`call()` uses Apify's synchronous dataset endpoint. `run()` waits for completion and returns items. `start()` returns a `RunHandle` immediately.

## MCP and agent skills

The public MCP endpoint exposes the same Actors to compatible agents:

- Endpoint: `https://adagasolutions.lu/mcp` (JSON-RPC POST)
- Discovery: `npx adaga-apify-toolbox mcp-tools`
- Developer documentation: https://adagasolutions.lu/developers/?utm_source=npm&utm_medium=readme&utm_campaign=adaga_toolbox
- Agent skills: https://adagasolutions.lu/developers/skills/?utm_source=npm&utm_medium=readme&utm_campaign=adaga_toolbox

The MCP endpoint passes the caller's Apify token directly to Apify. It does not provide free upstream data or bypass provider restrictions.

## Authentication and errors

Token resolution order: `--token`, `APIFY_TOKEN`, then `~/.adaga-toolbox/config.json` created by `adaga-toolbox init`. The config directory is mode `0700` and the token file mode `0600`.

Errors include `code`, HTTP `status` when available, `runId` when relevant, and `howToFix`. A wait timeout is not a failed scrape: resume the same run ID.

## Support and feedback

- Documentation and real runnable examples: https://adagasolutions.lu/toolbox/?utm_source=npm&utm_medium=readme&utm_campaign=adaga_toolbox
- Support policy and measured response times: https://adagasolutions.lu/support/?utm_source=npm&utm_medium=readme&utm_campaign=adaga_toolbox
- Authentic review links: https://adagasolutions.lu/reviews/?utm_source=npm&utm_medium=readme&utm_campaign=adaga_toolbox
- SDK bugs: https://github.com/jeffreyturov-dev/apify-scraping-toolbox/issues
- Actor-specific bugs: the Issues tab on the corresponding Apify Store listing

Use only public or authorized data. Respect website terms, robots rules where applicable, privacy law and platform restrictions. LinkedIn and Instagram may require account permission and can restrict automated access.

## License

MIT — Adaga Solutions S.à r.l.-S
