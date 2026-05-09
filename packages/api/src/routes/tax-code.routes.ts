import type { FastifyInstance } from 'fastify'
import { createTaxCodeService } from '../services/tax-code.service.js'

export async function taxCodeRoutes(fastify: FastifyInstance) {
  const service = createTaxCodeService(fastify.db)

  fastify.get('/tax-codes', async () => {
    const data = await service.list()
    return { data }
  })

  fastify.get('/tax-codes/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id)
    if (!data) return reply.code(404).send({ error: 'Tax code not found' })
    return { data }
  })

  fastify.post('/tax-codes', async (req, reply) => {
    const body = req.body as { name: string; rate: number; description?: string | null; is_taxable?: number }
    const data = await service.create(body)
    return reply.code(201).send({ data })
  })
}
