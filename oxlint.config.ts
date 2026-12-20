import { defineConfig, nodeConfig } from '@4mbl/lint/node';

export default defineConfig({
  extends: [nodeConfig()],
  // Vendored, generated Notion SDK types.
  ignorePatterns: ['src/notion-types/**'],
  overrides: [
    // Existing violations are scoped to affected files.
    {
      files: ['src/api/data-sources/query.ts'],
      rules: {
        'eslint/no-await-in-loop': 'off',
        'eslint/prefer-destructuring': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
      },
    },
    {
      files: [
        'src/api/data-sources/retrieve.ts',
        'src/api/databases/retrieve.ts',
        'src/api/pages/create.ts',
        'src/api/pages/move.ts',
        'src/api/pages/retrieve.ts',
        'src/api/pages/trash.ts',
        'src/api/pages/update.ts',
        'src/filter-builder.ts',
      ],
      rules: {
        'typescript/no-unsafe-type-assertion': 'off',
      },
    },
    {
      files: ['src/api/data-sources/search.ts'],
      rules: {
        'eslint/default-case': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
        'unicorn/consistent-function-scoping': 'off',
      },
    },
    {
      files: ['src/cli/entry.ts'],
      rules: {
        'unicorn/no-unreadable-array-destructuring': 'off',
      },
    },
    {
      files: ['src/cli/index.ts'],
      rules: {
        'eslint/no-underscore-dangle': 'off',
        'eslint/prefer-named-capture-group': 'off',
      },
    },
    {
      files: ['src/client.ts'],
      rules: {
        'typescript/promise-function-async': 'off',
      },
    },
    {
      files: ['src/data-iterator.ts'],
      rules: {
        'oxc/no-map-spread': 'off',
        'typescript/no-non-null-assertion': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
      },
    },
    {
      files: ['src/index.ts'],
      rules: {
        'oxc/no-barrel-file': 'off',
        'import/first': 'off',
        'import/newline-after-import': 'off',
        'typescript/consistent-type-imports': 'off',
        'typescript/consistent-type-exports': 'off',
        'unicorn/prefer-export-from': 'off',
      },
    },
    {
      files: ['src/internal/errors.ts'],
      rules: {
        'unicorn/custom-error-definition': 'off',
      },
    },
    {
      files: ['src/internal/fetch-with-retry.ts'],
      rules: {
        'eslint/no-await-in-loop': 'off',
        'eslint/no-param-reassign': 'off',
        'eslint/prefer-named-capture-group': 'off',
        'typescript/promise-function-async': 'off',
      },
    },
    {
      files: ['src/naw-types.ts'],
      rules: {
        'typescript/consistent-indexed-object-style': 'off',
      },
    },
    {
      files: ['src/page-builder.ts'],
      rules: {
        'eslint/class-methods-use-this': 'off',
        'eslint/curly': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
        'unicorn/prefer-ternary': 'off',
      },
    },
    {
      files: ['src/util.ts'],
      rules: {
        'eslint/curly': 'off',
        'eslint/guard-for-in': 'off',
        'eslint/no-param-reassign': 'off',
        'eslint/no-shadow': 'off',
        'eslint/no-underscore-dangle': 'off',
        'eslint/prefer-named-capture-group': 'off',
        'eslint/prefer-template': 'off',
        'typescript/no-dynamic-delete': 'off',
        'typescript/no-unsafe-type-assertion': 'off',
        'unicorn/prefer-logical-operator-over-ternary': 'off',
        'unicorn/prefer-ternary': 'off',
      },
    },
    {
      files: ['src/validation.ts'],
      rules: {
        'eslint/no-new': 'off',
      },
    },
  ],
});
