import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NotionClient, retrievePage } from '../src';

const id = '8b00d89e35574a3780afa2e929d7a80c';
const options = { notionToken: 'test-token' };
const page = { object: 'page', id };
const client = new NotionClient({ ...options, retry: true });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each([
  ['3', 3_000],
  ['Thu, 01 Jan 2026 00:00:03 GMT', 3_000],
  ['120', 60_000],
  ['120', 120_000, Infinity],
  ['Thu, 01 Jan 2026 00:02:00 GMT', 60_000],
  ['2147484', 2_147_484_000, Infinity],
])(
  'honors Retry-After %s with the configured cap before replaying a rate-limited write',
  async (retryAfter, delay, retryAfterCapMs) => {
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(429, 'rate_limited', retryAfter))
      .mockResolvedValueOnce(Response.json(page));
    vi.stubGlobal('fetch', fetch);

    const cappedClient =
      retryAfterCapMs === undefined
        ? client
        : new NotionClient({ ...options, retry: { retryAfterCapMs } });
    const result = cappedClient.pages.create({
      parent: { page_id: id },
      properties: {},
    });
    await vi.advanceTimersByTimeAsync(delay - 1);
    expect(fetch).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual(page);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]).toEqual(fetch.mock.calls[0]);
  },
);

test('backs off with jitter twice and surfaces the final Notion error', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable', '-1'))
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable'))
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable'));
  vi.stubGlobal('fetch', fetch);

  const result = expect(client.pages.retrieve(id)).rejects.toMatchObject({
    name: 'NotionError',
    code: 'service_unavailable',
  });
  await vi.advanceTimersByTimeAsync(1_124);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(2_249);
  expect(fetch).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  await result;
  expect(fetch).toHaveBeenCalledTimes(3);
});

test.each([500, 502, 504])(
  'retries HTTP %i on a read-only POST',
  async (status) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('Temporary failure', { status }))
      .mockResolvedValueOnce(
        Response.json({ results: [], has_more: false, next_cursor: null }),
      );
    vi.stubGlobal('fetch', fetch);

    const result = client.dataSources.query(id);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toMatchObject({ results: [] });
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);

test.each([502, 503, 504])(
  'surfaces a write HTTP %i even with Retry-After',
  async (status) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(status, 'temporary_failure', '0'));
    vi.stubGlobal('fetch', fetch);

    await expect(
      client.pages.create({ parent: { page_id: id }, properties: {} }),
    ).rejects.toMatchObject({ status });
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);

test('retries only on clients that opt in', async () => {
  const fetch = vi
    .fn()
    .mockImplementation(() => errorResponse(429, 'rate_limited', '0'));
  vi.stubGlobal('fetch', fetch);

  const defaultClient = new NotionClient(options);
  const disabledClient = new NotionClient({ ...options, retry: false });
  await expect(defaultClient.pages.retrieve(id)).rejects.toMatchObject({
    status: 429,
  });
  await expect(disabledClient.pages.retrieve(id)).rejects.toMatchObject({
    status: 429,
  });
  await expect(retrievePage(id, options)).rejects.toMatchObject({
    status: 429,
  });
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('uses the standalone fetch override for a single call', async () => {
  const globalFetch = vi.fn().mockResolvedValue(Response.json(page));
  vi.stubGlobal('fetch', globalFetch);
  const fetch = vi.fn().mockResolvedValue(errorResponse(429, 'rate_limited'));

  await expect(retrievePage(id, { ...options, fetch })).rejects.toMatchObject({
    status: 429,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(globalFetch).toHaveBeenCalledTimes(0);
  await expect(retrievePage(id, options)).resolves.toEqual(page);
  expect(globalFetch).toHaveBeenCalledTimes(1);
});

test('passes every retry attempt to the client method fetch override', async () => {
  const globalFetch = vi.fn().mockResolvedValue(Response.json(page));
  vi.stubGlobal('fetch', globalFetch);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(errorResponse(529, 'service_overload', '1'))
    .mockResolvedValueOnce(Response.json(page));

  const result = client.pages.retrieve(id, { fetch });
  await vi.advanceTimersByTimeAsync(1_000);
  await expect(result).resolves.toEqual(page);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1]).toEqual(fetch.mock.calls[0]);
  expect(globalFetch).toHaveBeenCalledTimes(0);
  await expect(client.pages.retrieve(id)).resolves.toEqual(page);
  expect(globalFetch).toHaveBeenCalledTimes(1);
});

test('uses the client-wide fetch unless the call provides its own', async () => {
  const fetch = vi.fn(async () => Response.json(page));
  const overridingFetch = vi.fn().mockResolvedValue(Response.json(page));
  const globalFetch = vi.fn();
  vi.stubGlobal('fetch', globalFetch);
  const customClient = new NotionClient({ ...options, fetch });

  await expect(customClient.pages.retrieve(id)).resolves.toEqual(page);
  await expect(
    customClient.pages.retrieve(id, { fetch: overridingFetch }),
  ).resolves.toEqual(page);
  await expect(customClient.pages.retrieve(id)).resolves.toEqual(page);

  expect(fetch).toHaveBeenCalledTimes(2);
  expect(overridingFetch).toHaveBeenCalledTimes(1);
  expect(globalFetch).not.toHaveBeenCalled();
});

test('applies the built-in retry policy to the client-wide fetch', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(errorResponse(429, 'rate_limited', '1'))
    .mockResolvedValueOnce(Response.json(page));
  const customClient = new NotionClient({ ...options, fetch, retry: true });

  const result = customClient.pages.retrieve(id);
  await vi.advanceTimersByTimeAsync(999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toEqual(page);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('caps Retry-After without invoking fallback timing', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(errorResponse(429, 'rate_limited', '120'))
    .mockResolvedValueOnce(Response.json(page));
  const delay = vi.fn(() => 5_000);
  const jitter = vi.fn((delayMs: number) => delayMs);
  const customClient = new NotionClient({
    ...options,
    fetch,
    retry: { retryAfterCapMs: 10_000, delay, jitter },
  });

  const result = customClient.pages.retrieve(id);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toEqual(page);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(delay).not.toHaveBeenCalled();
  expect(jitter).not.toHaveBeenCalled();
});

test('passes zero-based retry indices to custom delay and jitter', async () => {
  const fetch = vi.fn(async () => errorResponse(503, 'service_unavailable'));
  const delay = vi.fn((index: number) => 100 * (index + 1));
  const jitter = vi.fn((delayMs: number) => delayMs + 50);
  const customClient = new NotionClient({
    ...options,
    fetch,
    retry: { retries: 1, delay, jitter },
  });

  const result = expect(customClient.pages.retrieve(id)).rejects.toMatchObject({
    status: 503,
  });
  await vi.advanceTimersByTimeAsync(149);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await result;
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(delay.mock.calls).toEqual([[0]]);
  expect(jitter.mock.calls).toEqual([[100, 0]]);
});

test('jitter: false uses the fallback delay as-is', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable'))
    .mockResolvedValueOnce(Response.json(page));
  const customClient = new NotionClient({
    ...options,
    fetch,
    retry: { jitter: false },
  });

  const result = customClient.pages.retrieve(id);
  await vi.advanceTimersByTimeAsync(999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  await expect(result).resolves.toEqual(page);
});

test('an empty retry object uses defaults and zero retries disables replay', async () => {
  const fetch = vi.fn(async () => errorResponse(429, 'rate_limited', '0'));
  const defaultClient = new NotionClient({ ...options, fetch, retry: {} });
  const result = expect(defaultClient.pages.retrieve(id)).rejects.toMatchObject(
    { status: 429 },
  );
  await vi.runAllTimersAsync();
  await result;
  expect(fetch).toHaveBeenCalledTimes(3);

  const disabledClient = new NotionClient({
    ...options,
    fetch,
    retry: { retries: 0 },
  });
  await expect(disabledClient.pages.retrieve(id)).rejects.toMatchObject({
    status: 429,
  });
  expect(fetch).toHaveBeenCalledTimes(4);
});

test('a client iterator retries metadata and resumes a rate-limited query at the same cursor', async () => {
  const defaultFetch = vi.fn();
  const nextPage = { object: 'page', id: '00000000000000000000000000000002' };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable', '0'))
    .mockResolvedValueOnce(
      Response.json({ properties: { Name: { id: 'title', type: 'title' } } }),
    )
    .mockResolvedValueOnce(
      Response.json({ results: [page], has_more: true, next_cursor: 'next' }),
    )
    .mockResolvedValueOnce(errorResponse(429, 'rate_limited', '1'))
    .mockResolvedValueOnce(
      Response.json({
        results: [nextPage],
        has_more: false,
        next_cursor: null,
      }),
    );

  const notion = new NotionClient({
    ...options,
    fetch: defaultFetch,
    retry: { retries: 1 },
  });
  const result = Array.fromAsync(
    notion.dataSources.iterator(id, { fetch, yieldSize: 2 }),
  );
  await vi.advanceTimersByTimeAsync(999);

  const [metadata, metadataRetry, firstQuery, nextQuery] = fetch.mock.calls;
  expect(
    fetch.mock.calls.map(([, init]) => ({
      method: init?.method,
      cursor: init?.body
        ? JSON.parse(String(init.body)).start_cursor
        : undefined,
    })),
  ).toEqual([
    { method: 'GET', cursor: undefined },
    { method: 'GET', cursor: undefined },
    { method: 'POST', cursor: undefined },
    { method: 'POST', cursor: 'next' },
  ]);
  expect(metadataRetry).toEqual(metadata);
  expect(JSON.parse(String(firstQuery?.[1]?.body))).toMatchObject({
    sorts: [{ property: 'title', direction: 'ascending' }],
  });
  expect(defaultFetch).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toEqual([[page, nextPage]]);
  expect(fetch.mock.calls.slice(4)).toEqual([nextQuery]);
});

test('a client iterator makes one attempt when retries are disabled', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(errorResponse(429, 'rate_limited', '0'));
  const notion = new NotionClient({ ...options, fetch, retry: false });
  const iterator = notion.dataSources.iterator(id, {
    sort: { property: 'title', direction: 'ascending' },
  });

  await expect(iterator.next()).rejects.toMatchObject({ status: 429 });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a client builder retries reads and rate-limited writes but surfaces write server errors', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable', '0'))
    .mockResolvedValueOnce(Response.json(page))
    .mockResolvedValueOnce(errorResponse(429, 'rate_limited', '0'))
    .mockResolvedValueOnce(Response.json(page))
    .mockResolvedValueOnce(errorResponse(503, 'service_unavailable', '0'));
  const notion = new NotionClient({ ...options, fetch, retry: true });
  const builder = notion.pages.builder(id).title('Retry example');

  const read = builder.fetch(id);
  await vi.runAllTimersAsync();
  await expect(read).resolves.toEqual(page);

  const update = builder.update(id);
  await vi.runAllTimersAsync();
  await expect(update).resolves.toEqual(page);

  const failure = expect(builder.update(id)).rejects.toMatchObject({
    status: 503,
  });
  await vi.runAllTimersAsync();
  await failure;

  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual([
    'GET',
    'GET',
    'PATCH',
    'PATCH',
    'PATCH',
  ]);
  expect(fetch.mock.calls[0]).toEqual(fetch.mock.calls[1]);
  expect(fetch.mock.calls[2]).toEqual(fetch.mock.calls[3]);
  expect(
    new Headers(fetch.mock.calls[2]?.[1]?.headers).get('Authorization'),
  ).toBe('Bearer test-token');
  expect(JSON.parse(String(fetch.mock.calls[2]?.[1]?.body))).toMatchObject({
    properties: { Name: { title: [{ text: { content: 'Retry example' } }] } },
  });
});

function errorResponse(status: number, code: string, retryAfter?: string) {
  return Response.json(
    {
      object: 'error',
      status,
      code,
      message: code,
      request_id: 'test-request',
    },
    { status, headers: retryAfter ? { 'Retry-After': retryAfter } : undefined },
  );
}
