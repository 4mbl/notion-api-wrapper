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
import { removeProps, simplifyProps } from '../../util.js';

export async function retrieveDataSource(
  /** Notion data source id. */
  id: string,
  options?: QueryOptions,
) {
  const apiKey = getApiKey(options);
  const request = getNotionFetch(options);

  const response = await request(
    `https://api.notion.com/v1/data_sources/${id}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Notion-Version': options?.notionVersion ?? NOTION_VERSION,
      },
    },
  );

  if (!response.ok) {
    const errorJson = await readNotionJson<NotionErrorResponse>(response);
    throw new NotionError(errorJson);
  }

  const data = await readNotionJson<Notion.GetDataSourceResponse>(response);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These transforms preserve the data source branch of the response union.
  return removeProps(
    simplifyProps(data, options?.propOptions),
  ) as Notion.DataSourceObjectResponse;
}
