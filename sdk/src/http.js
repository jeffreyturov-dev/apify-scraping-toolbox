import { AdagaError } from './errors.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class HttpClient {
  constructor({ token, baseUrl = 'https://api.apify.com/v2', fetchImpl = globalThis.fetch, retries = 2 } = {}) {
    this.token = token;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.retries = retries;
    if (typeof this.fetch !== 'function') throw new Error('Node 20+ with fetch is required.');
  }

  async request(path, { method = 'GET', body, query, tokenRequired = true, signal } = {}) {
    if (tokenRequired && !this.token) {
      const { missingToken } = await import('./errors.js');
      throw missingToken();
    }
    const url = new URL(`${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const headers = { Accept: 'application/json', 'User-Agent': 'adaga-apify-toolbox/1.0.0' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let lastError;
    for (let attempt = 0; attempt <= this.retries; attempt += 1) {
      try {
        const response = await this.fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
        const text = await response.text();
        let data = null;
        if (text) {
          try { data = JSON.parse(text); } catch { data = { data: text }; }
        }
        if (response.ok) return data?.data ?? data;
        const apiError = data?.error || {};
        const retryable = response.status === 429 || response.status >= 500;
        if (retryable && attempt < this.retries) {
          const retryAfter = Number(response.headers.get('retry-after'));
          await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * (2 ** attempt));
          continue;
        }
        throw new AdagaError(apiError.message || `Apify API returned HTTP ${response.status}.`, {
          status: response.status,
          code: apiError.type || (response.status === 401 ? 'INVALID_TOKEN' : 'APIFY_HTTP_ERROR'),
          howToFix: response.status === 401
            ? 'Check APIFY_TOKEN. The token is sent only to api.apify.com.'
            : response.status === 402
              ? 'Check Apify balance, spending limit and maxTotalChargeUsd before retrying.'
              : 'Inspect the Actor input and Store documentation; use resume for an existing run instead of starting a duplicate.',
        });
      } catch (error) {
        lastError = error;
        if (error instanceof AdagaError || error.name === 'AbortError' || attempt >= this.retries) throw error;
        await sleep(250 * (2 ** attempt));
      }
    }
    throw lastError;
  }
}
