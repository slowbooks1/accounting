import type { FastifyInstance } from 'fastify'
import { CreateItemSchema, UpdateItemSchema } from '@slowbooks/shared'
import { createItemService } from '../services/item.service.js'

export async function itemRoutes(fastify: FastifyInstance) {
  const service = createItemService(fastify.db)

  fastify.get('/items', async (req) => {
    const { type } = req.query as { type?: string }
    const data = await service.list(req.companyId, type)
    return { data }
  })

  fastify.get('/items/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Item not found' })
    return { data }
  })

  fastify.post('/items', async (req, reply) => {
    const body = CreateItemSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/items/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateItemSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })
}
