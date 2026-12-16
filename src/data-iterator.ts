import { queryDataSource } from './api/data-sources/query.js';
import { retrieveDataSource } from './api/data-sources/retrieve.js';
import {
  getNotionFetch,
  resolveRetryOptions,
  withNotionRetries,
} from './internal/fetch-with-retry.js';
import type {
  QueryOptions,
  RequestOptions,
  RetryOptions,
} from './naw-types.js';
import type * as Notion from './notion-types/index.js';
import { validateObjectId } from './validation.js';

const DEFAULT_YIELD_SIZE = 1;

export type DataSourceOptions = QueryOptions & {
  /** How many items to yield at a time. Defaults to `1`. */
  yieldSize?: number;
  /** Enables retries for data-source reads. Iterator options override the default. */
  retry?: boolean | RetryOptions;
};

export class NotionDataSource<
  T extends Notion.PageObjectResponse = Notion.PageObjectResponse,
> {
  #dataSourceId: string;
  #queryOptions: Omit<DataSourceOptions, 'yieldSize'>;
  #primaryProperty: string | undefined;
  #properties: Notion.GetDataSourceResponse['properties'] | undefined;
  #yieldSize: number | undefined;

  get dataSourceId() {
    return this.#dataSourceId;
  }

  get properties() {
    return this.#properties;
  }

  constructor(dataSourceId: string, options?: DataSourceOptions) {
    validateObjectId(dataSourceId);

    this.#dataSourceId = dataSourceId;
    const { yieldSize, ...rest } = options ?? {};
    this.#queryOptions = rest;
    this.#yieldSize = yieldSize;
  }

  iterator(
    options?: Omit<DataSourceOptions, 'yieldSize'> & { yieldSize?: 1 },
  ): NotionDataSourceIterator<T, 1>;
  iterator<Y extends number>(
    options: DataSourceOptions & { yieldSize: Y },
  ): NotionDataSourceIterator<T, Y>;
  iterator(options?: DataSourceOptions): NotionDataSourceIterator<T, number> {
    const { yieldSize, ...iteratorOptions } = options ?? {};
    const queryOptions = getDataSourceQueryOptions({
      ...this.#queryOptions,
      ...iteratorOptions,
      retry: iteratorOptions.retry ?? this.#queryOptions.retry,
    });

    return new NotionDataSourceIterator(
      this,
      queryOptions,
      yieldSize ?? this.#yieldSize ?? DEFAULT_YIELD_SIZE,
    );
  }

  async getProperties(
    {
      notionToken,
      notionVersion,
      fetch,
    }: RequestOptions = getDataSourceQueryOptions(this.#queryOptions),
  ) {
    const data = await retrieveDataSource(this.#dataSourceId, {
      notionToken,
      notionVersion,
      fetch,
    });
    this.#properties = data.properties;
  }

  async getPrimaryPropertyId(options?: RequestOptions) {
    if (this.#primaryProperty) return this.#primaryProperty;
    if (!this.#properties) await this.getProperties(options);
    if (!this.#properties) return undefined;

    const columnsArray = Object.keys(this.#properties).map((key) => ({
      ...this.#properties![key],
    })) as Notion.GetDataSourceResponse['properties'][string][];

    const primary = columnsArray.find((col) => col.type === 'title');
    this.#primaryProperty = primary?.id;
    return this.#primaryProperty;
  }
}

class NotionDataSourceIterator<
  T extends Notion.PageObjectResponse,
  Y extends number,
> implements AsyncIterableIterator<Y extends 1 ? T : T[]> {
  #moreToFetch = true;
  #cursor: string | undefined | null;
  #dataSource: NotionDataSource<T>;
  #queryOptions: QueryOptions;
  #yieldSize: Y;
  #cachedResults: T[] = [];

  constructor(
    dataSource: NotionDataSource<T>,
    queryOptions: QueryOptions,
    yieldSize: Y,
  ) {
    this.#cursor = undefined;
    this.#dataSource = dataSource;
    this.#queryOptions = queryOptions;
    this.#yieldSize = yieldSize;
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<Y extends 1 ? T : T[]> {
    return this;
  }

  async next(): Promise<IteratorResult<Y extends 1 ? T : T[]>> {
    if (this.#cachedResults.length < this.#yieldSize) {
      const nextBatch = await this.#fetchNext();
      if (nextBatch) this.#cachedResults.push(...nextBatch);
    }

    if (this.#cachedResults.length === 0 && !this.#moreToFetch) {
      return { done: true, value: undefined };
    }

    const batch = await this.#getNextBatch();
    const value = (this.#yieldSize === 1 ? batch.at(0) : batch) as Y extends 1
      ? T
      : T[];

    if (!value) {
      return { done: true, value: undefined };
    }

    return { done: false, value };
  }

  async #getNextBatch(): Promise<T[]> {
    const nextBatch: T[] = [];
    while (
      this.#cachedResults.length > 0 &&
      nextBatch.length < this.#yieldSize
    ) {
      nextBatch.push(this.#cachedResults.shift()!);
    }
    return nextBatch;
  }

  async #fetchNext(): Promise<T[] | undefined> {
    if (!this.#moreToFetch) {
      return undefined;
    }

    if (this.#cursor === null) {
      this.#moreToFetch = false;
      return undefined;
    }

    const queryOptions = { ...this.#queryOptions };
    if (!queryOptions.sort) {
      const primaryProperty =
        await this.#dataSource.getPrimaryPropertyId(queryOptions);
      if (primaryProperty) {
        queryOptions.sort = {
          direction: 'ascending',
          property: primaryProperty,
        };
      }
    }

    const response = await queryDataSource(this.#dataSource.dataSourceId, {
      ...queryOptions,
      cursor: this.#cursor,
    });
    this.#cursor = response.cursor;
    if (!response.hasMore) this.#moreToFetch = false;
    return response.results as T[];
  }
}

function getDataSourceQueryOptions({
  retry,
  ...options
}: Omit<DataSourceOptions, 'yieldSize'>): QueryOptions {
  if (!retry) return options;

  const fetch = getNotionFetch(options);
  return {
    ...options,
    fetch: withNotionRetries(
      fetch,
      true,
      resolveRetryOptions(retry === true ? {} : retry),
    ),
  };
}
