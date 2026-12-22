// What every route shares: errors, login and role checks, rate limits, input checks.
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { log } from './log.ts'
import { auth } from './services/firebase.ts'

export class HttpError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} not found`)

export function checkInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) throw new HttpError(400, 'INVALID_INPUT', z.prettifyError(result.error))
  return result.data
}

type User = { uid: string; role: 'admin' | 'recruiter' }
type SignedIn = RequestHandler<Record<string, string>, unknown, unknown, unknown, { user: User }>

export const signedIn: SignedIn = async (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '') ?? ''
  const user = await auth.verifyIdToken(token).catch(() => undefined)
  if (!user) throw new HttpError(401, 'NOT_SIGNED_IN', 'Sign in first')
  const role = user.role as unknown // set by us with setCustomUserClaims
  if (role !== 'admin' && role !== 'recruiter') throw new HttpError(403, 'FORBIDDEN', 'This account has no role')
  res.locals.user = { uid: user.uid, role }
  next()
}

export const adminOnly: SignedIn = (_req, res, next) => {
  if (res.locals.user.role !== 'admin') throw new HttpError(403, 'FORBIDDEN', 'Only an admin can do this')
  next()
}

export const limitPerMinute = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    handler: () => {
      throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Too many requests. Try again in a minute')
    },
  })

// Express's own errors (bad JSON, body too large) carry a 4xx status. Anything else is our bug: log it, hide it.
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) return next(error)
  const { status = 500, code = 'BAD_REQUEST', message } = error as Partial<HttpError>
  if (status < 500) return void res.status(status).json({ error: { code, message } })
  log('request_failed', { method: req.method, path: req.path }, error)
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } })
}
