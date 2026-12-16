import { queryDataSource } from './api/data-sources/query.js';
import { retrieveDataSource } from './api/data-sources/retrieve.js';
import { searchFromDataSource } from './api/data-sources/search.js';
import { createPage } from './api/pages/create.js';
import { movePage } from './api/pages/move.js';
import { retrievePage } from './api/pages/retrieve.js';
import { trashPage } from './api/pages/trash.js';
import { updatePage } from './api/pages/update.js';
import { NOTION_VERSION } from './constants.js';
import { NotionDataSource, type DataSourceOptions } from './data-iterator.js';
import {
  getNotionFetch,
  resolveRetryOptions,
  withNotionRetries,
  type ResolvedRetryOptions,
} from './internal/fetch-with-retry.js';
import type {
  FetchOptions,
  RequestOptions,
  RetryOptions,
} from './naw-types.js';

import type { PageObjectResponse } from './notion-types/index.js';
import { PageBuilder } from './page-builder.js';

type NotionClientOptions = Omit<RequestOptions, 'fetch'> & {
  /** Default fetch implementation for this client. Per-call overrides take precedence. */
  fetch?: FetchOptions['fetch'];
  retry?: boolean | RetryOptions;
};

type ClientIteratorOptions = Omit<
  DataSourceOptions,
  'notionToken' | 'notionVersion' | 'yieldSize'
>;

export class NotionClient {
  #notionToken?: string;
  #notionVersion: string;
  #retry?: ResolvedRetryOptions;
  #fetch?: FetchOptions['fetch'];

  get notionVersion() {
    return this.#notionVersion;
  }

  constructor(options?: NotionClientOptions) {
    this.#notionToken = options?.notionToken;
    this.#notionVersion = options?.notionVersion ?? NOTION_VERSION;
    if (options?.retry) {
      this.#retry = resolveRetryOptions(
        options.retry === true ? {} : options.retry,
      );
    }
    this.#fetch = options?.fetch;
  }

  #requestOptions(options?: FetchOptions, readOnly?: boolean): RequestOptions {
    const fetch = options?.fetch ?? this.#fetch ?? getNotionFetch();

    return {
      notionToken: this.#notionToken,
      notionVersion: this.#notionVersion,
      fetch: this.#retry
        ? withNotionRetries(fetch, readOnly, this.#retry)
        : fetch,
    };
  }

  #iterateDataSource(
    id: string,
    options?: ClientIteratorOptions & { yieldSize?: 1 },
  ): AsyncIterableIterator<PageObjectResponse>;
  #iterateDataSource<Y extends number>(
    id: string,
    options: ClientIteratorOptions & { yieldSize: Y },
  ): AsyncIterableIterator<
    Y extends 1 ? PageObjectResponse : PageObjectResponse[]
  >;
  #iterateDataSource(
    id: string,
    options?: ClientIteratorOptions & { yieldSize?: number },
  ): AsyncIterableIterator<PageObjectResponse | PageObjectResponse[]> {
    return new NotionDataSource(id).iterator({
      ...options,
      ...this.#requestOptions(options, true),
      yieldSize: options?.yieldSize ?? 1,
    });
  }

  readonly dataSources = {
    iterator: this.#iterateDataSource.bind(this),

    retrieve: (
      id: Parameters<typeof retrieveDataSource>[0],
      options?: FetchOptions,
    ) => {
      return retrieveDataSource(id, this.#requestOptions(options, true));
    },

    query: (
      id: Parameters<typeof queryDataSource>[0],
      options?: Parameters<typeof queryDataSource>[1],
    ) => {
      return queryDataSource(id, {
        ...options,
        ...this.#requestOptions(options, true),
      });
    },

    search: (
      id: Parameters<typeof searchFromDataSource>[0],
      search: Parameters<typeof searchFromDataSource>[1],
      options?: Parameters<typeof searchFromDataSource>[2],
    ) => {
      return searchFromDataSource(id, search, {
        ...options,
        ...this.#requestOptions(options, true),
      });
    },
  };

  readonly pages = {
    builder: (id: string, options?: FetchOptions) => {
      return new PageBuilder(id, this.#requestOptions(options));
    },

    create: (
      body: Parameters<typeof createPage>[0],
      options?: FetchOptions,
    ) => {
      return createPage(body, this.#requestOptions(options));
    },

    retrieve: (
      id: Parameters<typeof retrievePage>[0],
      options?: FetchOptions,
    ) => {
      return retrievePage(id, this.#requestOptions(options, true));
    },

    update: (
      id: Parameters<typeof updatePage>[0],
      body: Parameters<typeof updatePage>[1],
      options?: FetchOptions,
    ) => {
      return updatePage(id, body, this.#requestOptions(options));
    },

    move: (
      id: Parameters<typeof movePage>[0],
      body: Parameters<typeof movePage>[1],
      options?: FetchOptions,
    ) => {
      return movePage(id, body, this.#requestOptions(options));
    },

    trash: (id: Parameters<typeof trashPage>[0], options?: FetchOptions) => {
      return trashPage(id, this.#requestOptions(options));
    },
  };
}
