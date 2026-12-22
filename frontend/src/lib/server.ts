// The way to our API. On the public site snapshot/server.ts takes the place of this file (see vite.config.ts).
import type { Method } from './api.ts'
import { idToken } from './auth.ts'

export const ask = async (method: Method, path: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${await idToken()}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
