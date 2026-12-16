import { NotionClient } from '../src';

// Allow two 60-second rate-limit waits plus request time.
export const LIVE_TEST_TIMEOUT_MS = 150_000;

export async function __cleanupOldDataSourcePages(opts: {
  dataSourceId: string;
  apiKey: string;
}) {
  const today = new Date();
  const cutoff = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 7,
  );

  const notion = new NotionClient({ notionToken: opts.apiKey, retry: true });
  const { results } = await notion.dataSources.query(opts.dataSourceId);

  const oldPages = results.filter(
    (page) =>
      !(page as any).properties.Name.title
        .map((t: any) => t.plain_text)
        .join('')
        .includes('[[ DO NOT DELETE ]]') &&
      new Date((page as any).created_time) < cutoff,
  );

  for (const page of oldPages) {
    // Cleanup is best-effort for each page.
    await notion.pages.trash(page.id).catch(() => undefined);
  }
}
