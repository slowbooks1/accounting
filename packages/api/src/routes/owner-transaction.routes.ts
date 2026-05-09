import type { FastifyInstance } from 'fastify'
import { CreateOwnerTransactionSchema } from '@slowbooks/shared'
import { createOwnerTransactionService } from '../services/owner-transaction.service.js'

export async function ownerTransactionRoutes(fastify: FastifyInstance) {
  const service = createOwnerTransactionService(fastify.db)

  fastify.get('/owner-transactions', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/owner-transactions/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Owner transaction not found' })
    return { data }
  })

  fastify.post('/owner-transactions', async (req, reply) => {
    const body = CreateOwnerTransactionSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })
}
