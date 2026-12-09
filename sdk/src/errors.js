export class AdagaError extends Error {
  constructor(message, { status = 0, code = 'ADAGA_ERROR', howToFix = '', runId = '', cause } = {}) {
    super(message, { cause });
    this.name = 'AdagaError';
    this.status = status;
    this.code = code;
    this.howToFix = howToFix;
    this.runId = runId;
  }

  toJSON() {
    return {
      verdict: 'error',
      code: this.code,
      message: this.message,
      status: this.status,
      howToFix: this.howToFix,
      runId: this.runId || undefined,
    };
  }
}

export function missingToken() {
  return new AdagaError('No Apify API token was provided.', {
    code: 'MISSING_TOKEN',
    howToFix: 'Set APIFY_TOKEN, pass { token } to AdagaToolbox, or run adaga-toolbox init.',
  });
}

export function actionError(prefix, error) {
  if (error instanceof AdagaError) return error;
  return new AdagaError(`${prefix}: ${error.message}`, {
    code: 'NETWORK_ERROR',
    howToFix: 'Check network access and retry. No new Actor run was created by this read operation.',
    cause: error,
  });
}
