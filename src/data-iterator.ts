import { queryDataSource } from './api/data-sources/query.js';
import { retrieveDataSource } from './api/data-sources/retrieve.js';
import type { QueryOptions, RequestOptions } from './naw-types.js';
import type * as Notion from './notion-types/index.js';
import { validateObjectId } from './validation.js';

const DEFAULT_YIELD_SIZE = 1;

export type DataSourceOptions = QueryOptions & {
  /** How many items to yield at a time. Defaults to `1`. */
  yieldSize?: number;
};

export class NotionDataSource<
  T extends Notion.PageObjectResponse = Notion.PageObjectResponse,
> {
  readonly #dataSourceId: string;
  readonly #queryOptions: QueryOptions;
  #primaryProperty: string | undefined;
  #properties: Notion.GetDataSourceResponse['properties'] | undefined;
  readonly #yieldSize: number | undefined;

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
    const queryOptions = { ...this.#queryOptions, ...iteratorOptions };

    return new NotionDataSourceIterator(
      this,
      queryOptions,
      yieldSize ?? this.#yieldSize ?? DEFAULT_YIELD_SIZE,
    );
  }

  async getProperties(
    { notionToken, notionVersion, fetch }: RequestOptions = this.#queryOptions,
  ) {
    const data = await retrieveDataSource(this.#dataSourceId, {
      notionToken,
      notionVersion,
      fetch,
    });
    this.#properties = data.properties;
  }

  async getPrimaryPropertyId(options?: RequestOptions) {
    if (this.#primaryProperty) {
      return this.#primaryProperty;
    }
    if (!this.#properties) {
      await this.getProperties(options);
    }
    if (!this.#properties) {
      return undefined;
    }

    const primary = Object.values(this.#properties).find(
      (property) => property.type === 'title',
    );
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
  readonly #dataSource: NotionDataSource<T>;
  readonly #queryOptions: QueryOptions;
  readonly #yieldSize: Y;
  readonly #cachedResults: T[] = [];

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
      if (nextBatch) {
        this.#cachedResults.push(...nextBatch);
      }
    }

    if (this.#cachedResults.length === 0 && !this.#moreToFetch) {
      return { done: true, value: undefined };
    }

    const batch = await this.#getNextBatch();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The runtime yield size selects the matching conditional return type.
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
      const result = this.#cachedResults.shift();
      if (result === undefined) {
        break;
      }
      nextBatch.push(result);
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
    if (!response.hasMore) {
      this.#moreToFetch = false;
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Preserve the page type supplied by the iterator caller.
    return response.results as T[];
  }
}
