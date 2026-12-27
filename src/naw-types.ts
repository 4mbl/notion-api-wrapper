import type { BuiltFilter } from './filter-builder.js';
import type * as Notion from './notion-types/index.js';

export type PropOptions = {
  remove?: {
    /** Removes created by and last edited by user ids from the page(s). */
    userIds?: boolean;
    /** Removes created time and last edited time from the page(s). */
    pageTimestamps?: boolean;
    url?: boolean;
    publicUrl?: boolean;
    objectType?: boolean;
    id?: boolean;
    icon?: boolean;
    cover?: boolean;
    parent?: boolean;
    inTrash?: boolean;
    customProps?: string[];
  };
  /** Allows only explicitly listed props to be kept. */
  keep?: string[];
  /** Moves nested properties to the top level of the page(s). */
  simplifyProps?: boolean;
  /** Makes the icon into an URL string no matter if it's an emoji or file. */
  simpleIcon?: boolean;
};

export type SortOption = {
  property: string;
  direction: 'ascending' | 'descending';
};

export type RetryOptions = {
  /** Number of retries after the initial attempt. Defaults to 2. */
  retries?: number;
  /** Fallback delay in milliseconds. The first retry has index 0. */
  delay?: (retryIndex: number) => number;
  /** Adds up to 25% jitter by default. Set to false to use the fallback delay as-is. */
  jitter?: false | ((delayMs: number, retryIndex: number) => number);
  /** Maximum wait for Retry-After in milliseconds. Defaults to 60_000. Use Infinity for no cap. */
  retryAfterCapMs?: number;
};

export type FetchOptions = {
  /** Custom fetch implementation. */
  fetch?: typeof fetch;
};

export type RequestOptions = FetchOptions & {
  notionToken?: string;
  notionVersion?: string;
};

export type QueryOptions = RequestOptions & {
  filter?: BuiltFilter;
  propOptions?: PropOptions;
  sort?: SortOption | SortOption[];
  /** How many items to fetch at a time. Defaults to 100. */
  batchSize?: number;
  includeTrashed?: boolean;
};

export type VerboseProperty = Notion.PageObjectResponse['properties'][number];

export type SimpleDatabasePage = {
  object: 'page';
  id: string;
  created_time?: string;
  last_edited_time?: string;
  created_by?: { object: 'user'; id: string };
  last_edited_by?: { object: 'user'; id: string };
  cover?: string;
  icon?: string;
  parent?: { type: 'database_source_id'; database_source_id: string };
  url?: string;
  publicUrl?: string;
  in_trash?: boolean;
} & SimpleProperties;

export type SimpleProperties = {
  // oxlint-disable-next-line typescript/consistent-indexed-object-style -- Preserve string | number in keyof SimpleProperties.
  [key: string]: SimpleProperty;
};

export type SimpleProperty =
  | string
  | number
  | null
  | boolean
  | Date
  | [Date, Date]
  | (string | number | null | boolean | Date)[];

/** Represents a Notion API compatible emoji character. */
export type EmojiRequest = Extract<
  Notion.DatabaseObjectResponse['icon'],
  { type: 'emoji'; emoji: string }
>['emoji'];

export type TimeZoneRequest =
  NonNullable<Notion.DatePropertyItemObjectResponse['date']> extends {
    time_zone: infer T;
  }
    ? T
    : never;
