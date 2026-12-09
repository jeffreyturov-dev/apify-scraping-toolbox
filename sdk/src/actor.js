import { AdagaError } from './errors.js';
import { RunHandle } from './run-handle.js';

const ACTOR_NAME = /^[a-z0-9][a-z0-9-]*$/;

export class ActorHandle {
  constructor(client, name) {
    if (!ACTOR_NAME.test(name)) throw new AdagaError('Use a lowercase Actor slug, for example google-maps-scraper.', { code: 'INVALID_ACTOR_NAME' });
    this.client = client;
    this.name = name;
    this.id = `travelmonitorlab~${name}`;
  }

  start(input = {}, options = {}) {
    return this.client.http.request(`/acts/${this.id}/runs`, {
      method: 'POST', body: input,
      query: {
        timeout: options.timeoutSecs,
        memory: options.memoryMbytes,
        maxTotalChargeUsd: options.maxTotalChargeUsd,
        waitForFinish: 0,
      },
    }).then((run) => new RunHandle(this.client, run.id));
  }

  async call(input = {}, options = {}) {
    return this.client.http.request(`/acts/${this.id}/run-sync-get-dataset-items`, {
      method: 'POST', body: input,
      query: {
        timeout: options.timeoutSecs ?? 300,
        memory: options.memoryMbytes,
        maxTotalChargeUsd: options.maxTotalChargeUsd,
        limit: options.limit,
        offset: options.offset,
        clean: true,
      },
    });
  }

  async run(input = {}, options = {}) {
    const handle = await this.start(input, options);
    if (options.wait === false) return handle;
    await handle.wait({ timeoutSecs: options.timeoutSecs ?? 300 });
    return options.returnHandle ? handle : handle.items({ limit: options.limit ?? 100, offset: options.offset ?? 0 });
  }

  lastRun() {
    return this.client.http.request(`/acts/${this.id}/runs/last`).then((run) => new RunHandle(this.client, run.id));
  }
}
