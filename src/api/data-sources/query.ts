import { getApiKey } from '../../auth.js';
import { NOTION_VERSION } from '../../constants.js';
import {
  NotionError,
  type NotionErrorResponse,
} from '../../internal/errors.js';
import { getNotionFetch } from '../../internal/fetch-with-retry.js';
import { readNotionJson } from '../../internal/response-json.js';
import type { QueryOptions } from '../../naw-types.js';
import type * as Notion from '../../notion-types/index.js';
import { processQueryData } from '../../util.js';
import { validateApiVersion, validateObjectId } from '../../validation.js';

export const DEFAULT_BATCH_SIZE = 100;

export async function queryDataSource(
  /** Notion data source id. */
  id: string,
  options?: QueryOptions & { cursor?: string | null; limit?: number },
) {
  validateObjectId(id);
  validateApiVersion(options?.notionVersion);

  const apiKey = getApiKey(options);
  const request = getNotionFetch(options);

  const limit = options?.limit ?? Infinity;

  const doQuery = async (cursor: string | null | undefined) => {
    const body = {
      start_cursor: cursor,
      filter: options?.filter,
      sorts:
        options?.sort &&
        (Array.isArray(options?.sort) ? options?.sort : [options?.sort]),
      page_size: options?.batchSize ?? DEFAULT_BATCH_SIZE,
      in_trash: options?.includeTrashed,
    };

    const response = await request(
      `https://api.notion.com/v1/data_sources/${id}/query`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Notion-Version': options?.notionVersion ?? NOTION_VERSION,
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errorJson = await readNotionJson<NotionErrorResponse>(response);
      throw new NotionError(errorJson);
    }

    const data = await readNotionJson<Notion.QueryDataSourceResponse>(response);

    return {
      data: processQueryData(data, options?.propOptions),
      cursor: data.next_cursor,
      hasMore: data.has_more,
    };
  };

  let nextCursor: string | undefined = options?.cursor ?? undefined;
  let hasMore = true;
  const allResults: (
    | Notion.PageObjectResponse
    | Notion.PartialPageObjectResponse
    | Notion.PartialDataSourceObjectResponse
    | Notion.DataSourceObjectResponse
  )[] = [];
  do {
    // oxlint-disable-next-line eslint/no-await-in-loop -- The next request needs the cursor from the previous page.
    const { cursor, data, hasMore: pageHasMore } = await doQuery(nextCursor);
    nextCursor = cursor ?? undefined;
    hasMore = pageHasMore;
    allResults.push(...data.results);
  } while (hasMore && allResults.length < limit);

  return { results: allResults, hasMore, cursor: nextCursor };
}
