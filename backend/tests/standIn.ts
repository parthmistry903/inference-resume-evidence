// A small local server that speaks the OpenAI protocol, so the model client is tested without a key or a real model.
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { text } from 'node:stream/consumers'
import type { Answer } from '../../shared/types.ts'
import { config } from '../src/config.ts'

export type Request = { model: string; messages: { role: string; content: string }[]; response_format: { type: string; json_schema: { strict: boolean } } }
type Reply = { status?: number; headers?: Record<string, string>; body: object }

export const says = (content: string): Reply => ({ body: { choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] } })
export const answers = (answer: Answer) => says(JSON.stringify(answer))
export const tooMany = (seconds?: string, code = 'rate_limit_exceeded'): Reply => ({
  status: 429,
  headers: seconds === undefined ? {} : { 'retry-after': seconds },
  body: { error: { message: 'Slow down', code } },
})

// Replies in this order. The last one is repeated.
export const replies: Reply[] = []
export const requests: Request[] = []

const server = createServer((request: IncomingMessage, response) => {
  void text(request).then((body) => {
    requests.push(JSON.parse(body) as Request)
    const reply = replies.length > 1 ? replies.shift()! : replies[0]!
    response.writeHead(reply.status ?? 200, { 'content-type': 'application/json', ...reply.headers }).end(JSON.stringify(reply.body))
  })
})

export async function startStandIn() {
  await new Promise<void>((ready) => server.listen(0, ready))
  const MODEL_BASE_URL = `http://localhost:${(server.address() as AddressInfo).port}/v1`
  Object.assign(config, { MODEL_BASE_URL, MODEL_NAME: 'stand-in', MODEL_API_KEY: 'secret-test-key' })
}

export function stopStandIn() {
  server.closeAllConnections()
  server.close()
}

export function willReply(...next: Reply[]) {
  replies.splice(0, Infinity, ...next)
  requests.length = 0
}
