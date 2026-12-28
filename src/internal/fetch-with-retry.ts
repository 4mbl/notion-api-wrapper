import type { FetchOptions, RetryOptions } from '../naw-types.js';

const DEFAULT_RETRIES = 2;
const INITIAL_RETRY_DELAY_MS = 1000;
const RETRY_JITTER_RATIO = 0.25;
const DEFAULT_RETRY_AFTER_CAP_MS = 60_000;
const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

export type ResolvedRetryOptions = ReturnType<typeof resolveRetryOptions>;

export function withNotionRetries(
  request: typeof fetch,
  readOnly: boolean | undefined,
  options: ResolvedRetryOptions,
): typeof fetch {
  return async (input, init) =>
    fetchWithRetry(
      request,
      input,
      init,
      readOnly ?? init?.method === 'GET',
      options,
    );
}

export function resolveRetryOptions(options: RetryOptions) {
  const {
    retries = DEFAULT_RETRIES,
    delay = (retryIndex) => INITIAL_RETRY_DELAY_MS * 2 ** retryIndex,
    jitter = (delayMs) => delayMs * (1 + Math.random() * RETRY_JITTER_RATIO),
    retryAfterCapMs = DEFAULT_RETRY_AFTER_CAP_MS,
  } = options;

  if (!Number.isSafeInteger(retries) || retries < 0) {
    throw new RangeError('retry.retries must be a non-negative safe integer.');
  }
  if (Number.isNaN(retryAfterCapMs) || retryAfterCapMs < 0) {
    throw new RangeError('retry.retryAfterCapMs must be non-negative.');
  }

  return {
    retries,
    delay,
    jitter: jitter === false ? (delayMs: number) => delayMs : jitter,
    retryAfterCapMs,
  };
}

export function getNotionFetch(options?: FetchOptions): typeof fetch {
  return options?.fetch ?? (async (input, init) => fetch(input, init));
}

async function fetchWithRetry(
  request: typeof fetch,
  input: Parameters<typeof fetch>[0],
  init: RequestInit | undefined,
  readOnly: boolean,
  { retries, delay, jitter, retryAfterCapMs }: ResolvedRetryOptions,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each attempt starts after the previous attempt and its backoff.
    const response = await request(input, init);
    if (attempt >= retries || !canRetry(response.status, readOnly)) {
      return response;
    }

    const retryAfter = parseRetryAfter(response.headers.get('Retry-After'));
    // oxlint-disable-next-line eslint/no-await-in-loop -- Release the response body before retrying.
    await response.body?.cancel();

    const waitMs =
      retryAfter === undefined
        ? jitter(delay(attempt), attempt)
        : Math.min(retryAfter, retryAfterCapMs);
    if (!Number.isFinite(waitMs) || waitMs < 0) {
      throw new RangeError('Retry delay must be finite and non-negative.');
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- Wait for backoff before the next attempt.
    await waitForRetry(waitMs);
  }
}

function canRetry(status: number, readOnly: boolean): boolean {
  return (
    status === 429 ||
    status === 529 ||
    (readOnly &&
      (status === 500 || status === 502 || status === 503 || status === 504))
  );
}

function parseRetryAfter(header: string | null): number | undefined {
  const value = header?.trim();
  if (!value) {
    return undefined;
  }
  if (/^\d+$/.test(value)) {
    const delay = Number(value) * 1000;
    return Number.isSafeInteger(delay) ? delay : undefined;
  }
  if (!/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(value)) {
    return undefined;
  }

  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

async function waitForRetry(delayMs: number): Promise<void> {
  // A single timer cannot represent waits longer than MAX_TIMER_DELAY_MS.
  let remainingMs = delayMs;
  while (remainingMs > MAX_TIMER_DELAY_MS) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Wait for each timer segment in sequence.
    await new Promise<void>((resolve) =>
      setTimeout(resolve, MAX_TIMER_DELAY_MS),
    );
    remainingMs -= MAX_TIMER_DELAY_MS;
  }
  await new Promise<void>((resolve) => setTimeout(resolve, remainingMs));
}
