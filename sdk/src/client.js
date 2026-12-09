import { HttpClient } from './http.js';
import { ActorHandle } from './actor.js';
import { RunHandle } from './run-handle.js';
import { AdagaError } from './errors.js';

export class AdagaToolbox {
  constructor({ token = process.env.APIFY_TOKEN, baseUrl, fetch: fetchImpl, retries } = {}) {
    this.http = new HttpClient({ token, baseUrl, fetchImpl, retries });
    this.maps = {
      search: async (query, { maxResults = 10, ...input } = {}, options = {}) => {
        if (typeof query !== 'string' || !query.trim()) throw new AdagaError('A Google Maps search query is required.', { code: 'MISSING_QUERY' });
        if (!Number.isInteger(maxResults) || maxResults < 1) throw new AdagaError('maxResults must be a positive integer.', { code: 'INVALID_MAX_RESULTS' });
        return this.actor('google-maps-scraper').run({
          searchStringsArray: [query.trim()], maxCrawledPlacesPerSearch: maxResults, maxResults, ...input,
        }, options);
      },
    };
    this.visibility = {
      track: async ({ brand, domain, queries, ...input }, options = {}) => {
        if (!brand || !domain || !Array.isArray(queries) || queries.length === 0) {
          throw new AdagaError('brand, domain and a non-empty queries array are required.', { code: 'INVALID_VISIBILITY_INPUT' });
        }
        return this.actor('ai-brand-visibility-tracker').run({ brand, officialDomain: domain, queries, ...input }, options);
      },
    };
  }

  actor(name) { return new ActorHandle(this, name); }
  run(id) { return new RunHandle(this, id); }

  async listPublicActors({ limit = 100 } = {}) {
    const response = await this.http.request('/store', {
      query: { username: 'travelmonitorlab', limit, includeUnrunnableActors: true },
      tokenRequired: false,
    });
    return response?.items || response || [];
  }

  async me() { return this.http.request('/users/me'); }
}
