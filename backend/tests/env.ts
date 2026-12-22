// Settings for the tests. They use the same running services as the app, but their own corner of each:
// new buckets, queues, keys and databases for every test file, and a separate Firebase project.
import { randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

Object.assign(process.env, parseEnv(readFileSync('../.env', 'utf8')))
const run = randomInt(1e9)
const root = `mongodb://root:${process.env.MONGO_ROOT_PASSWORD}@localhost`

Object.assign(process.env, {
  MONGO_URL: `${root}/test_${run}?authSource=admin`,
  VAULT_URL: `${root}/test_vault_${run}?authSource=admin`,
  AWS_ENDPOINT_URL: 'http://localhost:4566',
  AWS_NAME_PREFIX: `test-${run}`,
  FIREBASE_PROJECT_ID: 'demo-inference-test',
  FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099',
  FIRESTORE_EMULATOR_HOST: 'localhost:8080',
  MODEL_API_KEY: '', // never the real model, even when .env has a key
  PORT: '3100', // used only by the copy of the API that crash.test.ts starts
})
