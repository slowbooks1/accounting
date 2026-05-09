import type { FastifyRequest, FastifyReply } from 'fastify'
import { createHmac, timingSafeEqual } from 'crypto'

interface JwtPayload {
  sub: string
  company_id?: string
  exp: number
  iat: number
}

function base64UrlDecode(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(padded, 'base64').toString('utf8')
}

function verifyJwt(token: string, secret: string): JwtPayload {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Invalid token format')

  const [header, payload, signature] = parts
  const expected = createHmac('sha256', secret)
    .update(header + '.' + payload)
    .digest('base64url')

  const sigBuf = Buffer.from(signature)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Invalid token signature')
  }

  const decoded = JSON.parse(base64UrlDecode(payload)) as JwtPayload

  if (decoded.exp && decoded.exp * 1000 < Date.now()) {
    throw new Error('Token expired')
  }

  return decoded
}

export function createJwt(payload: { sub: string; company_id?: string }, secret: string, expiresInSeconds: number = 86400): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = Buffer.from(JSON.stringify({
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  })).toString('base64url')
  const signature = createHmac('sha256', secret)
    .update(header + '.' + body)
    .digest('base64url')
  return `${header}.${body}.${signature}`
}

export async function authMiddleware(req: FastifyRequest, reply: FastifyReply) {
  const secret = process.env.JWT_SECRET

  // Phase 1: No JWT_SECRET = single-user mode, no auth required
  if (!secret) {
    ;(req as unknown as { userId: string }).userId = 'local'
    return
  }

  // Phase 3: JWT authentication required
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    console.warn('[SECURITY] Unauthenticated request:', req.method, req.url, req.ip)
    return reply.code(401).send({ error: 'Authorization required. Provide a Bearer token.' })
  }

  try {
    const token = authHeader.slice(7)
    const payload = verifyJwt(token, secret)
    ;(req as unknown as { userId: string }).userId = payload.sub
    if (payload.company_id) {
      ;(req as unknown as { companyId: string }).companyId = payload.company_id
    }
  } catch (err) {
    console.warn('[SECURITY] Invalid token:', req.method, req.url, req.ip)
    return reply.code(401).send({ error: err instanceof Error ? err.message : 'Invalid token' })
  }
}

export function requireAuth() {
  return authMiddleware
}
