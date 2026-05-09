import type { FastifyRequest } from 'fastify'

export function getCompanyId(req: FastifyRequest): string {
  const fromHeader = req.headers['x-company-id']
  if (typeof fromHeader === 'string' && fromHeader.length > 0) return fromHeader

  const fromQuery = (req.query as Record<string, unknown>)?.company_id
  if (typeof fromQuery === 'string' && fromQuery.length > 0) return fromQuery

  return 'default'
}
