import type {
  PropOptions,
  SimpleDatabasePage,
  SimpleProperty,
  VerboseProperty,
} from './naw-types.js';
import type * as Notion from './notion-types/index.js';

export function processQueryData(
  data: Notion.QueryDataSourceResponse,
  options?: PropOptions,
) {
  let result = data;
  if (options?.remove || options?.keep) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A query response remains a query response after property removal.
    result = removeProps(result, options) as Notion.QueryDataSourceResponse;
  }

  if (options?.simplifyProps) {
    result = simplifyProps(result, options);
  }
  return result;
}

export function removeProps(
  // oxlint-disable-next-line typescript/no-explicit-any
  data: any,
  options?: PropOptions,
): Notion.QueryDataSourceResponse | Notion.DataSourceObjectResponse {
  const removeMetadata: string[] = [];

  if (options?.remove?.userIds) {
    removeMetadata.push('created_by', 'last_edited_by');
  }
  if (options?.remove?.url) {
    removeMetadata.push('url');
  }
  if (options?.remove?.publicUrl) {
    removeMetadata.push('public_url');
  }
  if (options?.remove?.pageTimestamps) {
    removeMetadata.push('created_time', 'last_edited_time');
  }
  if (options?.remove?.objectType) {
    removeMetadata.push('object');
  }
  if (options?.remove?.id) {
    removeMetadata.push('id');
  }
  if (options?.remove?.icon) {
    removeMetadata.push('icon');
  }
  if (options?.remove?.cover) {
    removeMetadata.push('cover');
  }
  if (options?.remove?.parent) {
    removeMetadata.push('parent');
  }
  if (options?.remove?.inTrash) {
    removeMetadata.push('in_trash');
  }

  if (options?.keep || options?.remove?.customProps) {
    for (const item of data.results) {
      if (options?.keep && options?.keep?.length > 0) {
        const originalProperties = item.properties;
        delete item.properties;
        item.properties = {};
        for (const keeper of options.keep) {
          item.properties[keeper] = originalProperties[keeper];
        }
      }
      if (options?.remove?.customProps) {
        for (const prop of options.remove.customProps) {
          // oxlint-disable-next-line typescript/no-dynamic-delete -- Remove caller-selected keys in place.
          delete item.properties[prop];
        }
      }
    }
  }

  if (data.object === 'list') {
    // oxlint-disable-next-line typescript/no-explicit-any
    const removeMetadataFromPage = (obj: any) => {
      for (const prop of removeMetadata) {
        // oxlint-disable-next-line typescript/no-dynamic-delete -- Remove metadata keys selected by the caller in place.
        delete obj[prop];
      }
      return obj;
    };

    return {
      ...data,
      // oxlint-disable-next-line typescript/no-explicit-any
      results: data.results.map((page: any) => removeMetadataFromPage(page)),
    };
  } else if (data.object === 'database') {
    // oxlint-disable-next-line typescript/no-explicit-any
    const removeMetadataFromPage = (obj: any) => {
      for (const prop of removeMetadata) {
        // oxlint-disable-next-line typescript/no-dynamic-delete -- Remove metadata keys selected by the caller in place.
        delete obj[prop];
      }
      return obj;
    };

    return removeMetadataFromPage(data);
  }

  return data;
}

// oxlint-disable-next-line typescript/no-explicit-any
export function simplifyProps(data: any, options?: PropOptions) {
  if (!data) {
    return [];
  }
  if (!options?.simplifyProps && !options?.simpleIcon) {
    return data;
  }

  for (const page of data.results) {
    if (options?.simpleIcon && page.icon) {
      const iconUrl = getIconUrl(page.icon).url;
      page.icon = iconUrl ?? null;
    }

    if (options.simplifyProps && page.properties) {
      for (const prop of Object.keys(page.properties)) {
        page[prop] = simplifyProp(page.properties[prop], options);
        // oxlint-disable-next-line typescript/no-dynamic-delete -- Remove the original property after moving its simplified value.
        delete page.properties[prop];
      }
      if (Object.keys(page.properties).length === 0) {
        delete page.properties;
      }
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Preserve the existing public return type for simplified results.
  return data as SimpleDatabasePage[];
}

function simplifyProp(
  prop: VerboseProperty,
  options?: PropOptions,
): SimpleProperty {
  switch (prop.type) {
    case 'title': {
      return prop.title
        .map((text: Notion.RichTextItemResponse) => text.plain_text)
        .join('');
    }
    case 'rich_text': {
      return prop.rich_text
        .map((text: Notion.RichTextItemResponse) => text.plain_text)
        .join('');
    }
    case 'number': {
      return prop.number;
    }
    case 'select': {
      return prop.select?.name ?? null;
    }
    case 'multi_select': {
      return prop.multi_select?.map((option: { name: string }) => option.name);
    }
    case 'status': {
      return prop.status?.name ?? null;
    }
    case 'date': {
      return prop.date?.start ? new Date(prop.date?.start) : null;
    }
    case 'people': {
      return prop.people?.map((person: { id: string }) => person.id);
    }
    case 'files': {
      return prop.files?.map((value) =>
        value.type === 'file'
          ? value.file.url
          : value.type === 'external'
            ? value.external.url
            : null,
      );
    }
    case 'checkbox': {
      return prop.checkbox;
    }
    case 'url': {
      return prop.url;
    }
    case 'email': {
      return prop.email;
    }
    case 'phone_number': {
      return prop.phone_number;
    }
    case 'formula': {
      if (prop.formula.type === 'string') {
        return prop.formula.string;
      }
      if (prop.formula.type === 'number') {
        return prop.formula.number;
      }
      if (prop.formula.type === 'boolean') {
        return prop.formula.boolean;
      }
      if (prop.formula.type === 'date') {
        return prop.formula.date?.start ?? null;
      }
      return null;
    }
    case 'relation': {
      return prop.relation?.map((relation: { id: string }) => relation.id);
    }
    case 'rollup': {
      if (prop.rollup.type === 'array') {
        const rollup = prop.rollup.array;
        const simpleRollup = rollup?.map((item) =>
          simplifyProp({ ...item, id: prop.id }, options),
        );
        const flattenRollup = simpleRollup.flat();
        return flattenRollup;
      } else if (prop.rollup.type === 'date') {
        return prop.rollup.date?.start ?? null;
      } else if (prop.rollup.type === 'number') {
        return prop.rollup.number;
      }
      return null;
    }
    case 'created_time': {
      return prop.created_time;
    }
    case 'created_by': {
      return options?.remove?.userIds ? null : prop.created_by.id;
    }
    case 'last_edited_time': {
      return prop.last_edited_time;
    }
    case 'last_edited_by': {
      return options?.remove?.userIds ? null : prop.last_edited_by.id;
    }
    case 'unique_id': {
      return `${prop.unique_id.prefix}-${prop.unique_id.number}`;
    }
    case 'verification': {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The public property type excludes undefined, but verification may be absent.
      return prop.verification?.state as string;
    }

    default: {
      return prop.id;
    }
  }
}

function emojiToHex(emoji: string) {
  const codePoints = Array.from(emoji).map((char) => char.codePointAt(0));
  const hexCode = codePoints
    .map((codePoint) => codePoint?.toString(16))
    .join('');

  return hexCode;
}

export function getIconUrl(icon: Notion.DatabaseObjectResponse['icon']) {
  let iconUrl: string | undefined = undefined;
  if (icon?.type === 'external') {
    iconUrl = icon?.external?.url;
  } else if (icon?.type === 'file') {
    iconUrl = icon?.file?.url;
  } else if (icon?.type === 'emoji') {
    iconUrl = `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${emojiToHex(
      icon.emoji,
    )}.png`;
  }
  return {
    type: icon?.type,
    url: iconUrl,
  };
}

export function geDatabasetIdFromUrl(url: string) {
  const regex = /\/(?<databaseId>[^/?]+)\?/;
  const match = regex.exec(url);
  return match?.groups?.['databaseId'] ?? null;
}
