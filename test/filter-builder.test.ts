import { expect, test } from 'vitest';
import { FilterBuilder } from '../src/filter-builder.js';

test('build returns undefined when no filters were added', () => {
  const builder = new FilterBuilder();

  expect(builder.build('AND')).toBeUndefined();
  expect(builder.build('OR')).toBeUndefined();
});
