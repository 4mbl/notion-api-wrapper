module.exports = {
  hooks: {
    readPackage(pkg) {
      // ESLint requires the TypeScript 6 JavaScript compiler API.
      if (
        (pkg.name === 'typescript-eslint' ||
          pkg.name.startsWith('@typescript-eslint/') ||
          pkg.name === 'ts-api-utils') &&
        pkg.peerDependencies?.typescript
      ) {
        pkg.dependencies ??= {};
        pkg.dependencies.typescript = 'npm:@typescript/typescript6@6.0.2';
        delete pkg.peerDependencies.typescript;
      }
      return pkg;
    },
  },
};
