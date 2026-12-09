import { AdagaError } from './errors.js';

const FINAL = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT']);

export class RunHandle {
  constructor(client, id) {
    if (!id || !/^[A-Za-z0-9]+$/.test(id)) throw new AdagaError('Invalid Actor run ID.', { code: 'INVALID_RUN_ID' });
    this.client = client;
    this.id = id;
  }

  async get() {
    return this.client.http.request(`/actor-runs/${this.id}`);
  }

  async datasetId() {
    const run = await this.get();
    if (!run.defaultDatasetId) {
      throw new AdagaError('Run has no default dataset.', {
        code: 'DATASET_UNAVAILABLE', runId: this.id,
        howToFix: 'Inspect the run status and logs. A failed or empty run may not expose a dataset.',
      });
    }
    return run.defaultDatasetId;
  }

  async wait({ timeoutSecs = 300, pollIntervalMs = 1500, signal } = {}) {
    const deadline = Date.now() + timeoutSecs * 1000;
    while (Date.now() <= deadline) {
      const run = await this.get();
      if (FINAL.has(run.status)) {
        if (run.status !== 'SUCCEEDED') {
          throw new AdagaError(`Actor run finished with status ${run.status}.`, {
            code: 'RUN_NOT_SUCCEEDED',
            runId: this.id,
            howToFix: `Inspect https://console.apify.com/actors/runs/${this.id} and resume after correcting the cause.`,
          });
        }
        return run;
      }
      if (signal?.aborted) throw new AdagaError('Wait aborted.', { code: 'WAIT_ABORTED', runId: this.id });
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new AdagaError(`Run is still active after ${timeoutSecs}s.`, {
      code: 'WAIT_TIMEOUT',
      runId: this.id,
      howToFix: `Resume the same run with adaga-toolbox resume ${this.id}; do not start a duplicate.`,
    });
  }

  async items({ limit = 100, offset = 0, clean = true } = {}) {
    const datasetId = await this.datasetId();
    return this.client.http.request(`/datasets/${datasetId}/items`, {
      query: { limit, offset, clean },
    });
  }

  async *iterateItems({ pageSize = 100, maxItems = Infinity } = {}) {
    let offset = 0;
    let yielded = 0;
    while (yielded < maxItems) {
      const page = await this.items({ limit: Math.min(pageSize, maxItems - yielded), offset });
      if (!Array.isArray(page) || page.length === 0) return;
      for (const item of page) {
        yield item;
        yielded += 1;
        if (yielded >= maxItems) return;
      }
      if (page.length < pageSize) return;
      offset += page.length;
    }
  }
}
