import type { FastifyInstance } from 'fastify'
import { createTermsService } from '../services/terms.service.js'

export async function termsRoutes(fastify: FastifyInstance) {
  const service = createTermsService(fastify.db)

  fastify.get('/terms', async () => {
    const data = await service.list()
    return { data }
  })

  fastify.get('/terms/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id)
    if (!data) return reply.code(404).send({ error: 'Term not found' })
    return { data }
  })

  fastify.post('/terms', async (req, reply) => {
    const body = req.body as { name: string; due_days?: number; discount_days?: number; discount_pct?: number }
    const data = await service.create(body)
    return reply.code(201).send({ data })
  })
}
