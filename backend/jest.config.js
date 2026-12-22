export default {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '\\.ts$': './tests/strip-types.js' },
  setupFiles: ['./tests/env.ts'],
  testTimeout: 30_000,
}
