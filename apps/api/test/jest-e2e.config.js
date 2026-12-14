/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.e2e-spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/support/env.ts'],
  // The generated Prisma client imports its own files with a .js extension that ts-jest does not resolve
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
}
