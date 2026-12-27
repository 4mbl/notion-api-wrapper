import { retrieveDatabase } from '../api/databases/retrieve.js';

export type Command = {
  run: (arg: string) => void;
  description: string;
};

export async function fetchDataSources(
  input: string,
  options?: { noPrint?: boolean },
) {
  const dbId =
    input.length === 32
      ? input
      : extractDatabaseId(input, {
          noPrint: true,
        });

  if (!dbId) {
    if (!options?.noPrint) {
      console.error('Invalid database ID');
    }
    return;
  }

  return retrieveDatabase(dbId).then((db) => {
    const sources = db.data_sources.map((ds) => ds.id);
    if (!options?.noPrint) {
      console.log(sources.join('\n'));
    }
    return sources;
  });
}

export function extractPageId(input: string, options?: { noPrint?: boolean }) {
  if (!input || typeof input !== 'string') {
    if (!options?.noPrint) {
      console.error('Invalid URL');
    }
    return;
  }

  const pageId = input.replace(/.*(?<pageId>[0-9a-f]{32}).*/i, '$<pageId>');
  const formattedId = _formatUuid(pageId);
  if (!options?.noPrint) {
    console.log(formattedId);
  }
  return formattedId;
}

export function extractDatabaseId(
  input: string,
  options?: { noPrint?: boolean },
) {
  if (!input || typeof input !== 'string') {
    console.error('Invalid URL');
  }

  const match = /[0-9a-f]{32}/.exec(input);
  const dbId = match?.[0];
  if (!match || dbId === undefined) {
    if (!options?.noPrint) {
      console.error('No database ID found');
    }
    return;
  }

  const formattedId = _formatUuid(dbId);
  if (!options?.noPrint) {
    console.log(formattedId);
  }
  return formattedId;
}

export function extractBlockId(
  urlWithBlock: string,
  options?: { noPrint?: boolean },
) {
  if (!urlWithBlock || typeof urlWithBlock !== 'string') {
    console.error('Invalid URL');
    return;
  }

  const blockId = /#(?:block-)?(?<blockId>[0-9a-f]{32})/i.exec(urlWithBlock)
    ?.groups?.['blockId'];
  if (blockId) {
    const formattedId = _formatUuid(blockId);
    if (!options?.noPrint) {
      console.log(formattedId);
    }
    return formattedId;
  }

  console.error('No block ID found');
}

function _formatUuid(input: string) {
  return input
    .toLowerCase()
    .replace(
      /^(?<part1>.{8})(?<part2>.{4})(?<part3>.{4})(?<part4>.{4})(?<part5>.{12})$/,
      '$<part1>-$<part2>-$<part3>-$<part4>-$<part5>',
    );
}
