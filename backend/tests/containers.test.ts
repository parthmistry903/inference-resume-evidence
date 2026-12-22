// What Docker Compose promises: the parser has no internet, and the worker has no vault.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, test } from '@jest/globals'

// Runs a line of code inside a running container and returns what it prints.
async function runIn(service: string, code: string) {
  const { stdout } = await promisify(execFile)('docker', ['compose', 'exec', '-T', service, 'node', '-e', code])
  return stdout.trim()
}

const reachInternet = `fetch('https://1.1.1.1', { signal: AbortSignal.timeout(5000) })
  .then(() => console.log('reached'), () => console.log('blocked'))`

const readVault = (url: string) => `const { MongoClient } = require('mongodb')
  const client = new MongoClient(${url})
  client.db('vault').collection('people').findOne()
    .then(() => console.log('allowed'), (error) => console.log(error.codeName))
    .then(() => client.close())`

test('the parser cannot reach the internet', async () => {
  expect(await runIn('parser', reachInternet)).toBe('blocked')
  expect(await runIn('worker', reachInternet)).toBe('reached') // so the check above means something
})

test('the worker cannot open the vault, and the parser can', async () => {
  expect(await runIn('worker', 'console.log(process.env.VAULT_URL)')).toBe('undefined')
  expect(await runIn('worker', readVault('process.env.MONGO_URL'))).toBe('Unauthorized')
  expect(await runIn('parser', readVault('process.env.VAULT_URL'))).toBe('allowed')
})
