import { defineConfig, nodeConfig } from '@4mbl/lint/node';

export default defineConfig({
  extends: [nodeConfig()],
  // Vendored, generated Notion SDK types.
  ignorePatterns: ['src/notion-types/**'],
});
