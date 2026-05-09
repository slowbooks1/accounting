import type { FastifyInstance } from 'fastify'
import { CreateTransactionRuleSchema } from '@slowbooks/shared'
import { createTransactionRuleService } from '../services/transaction-rule.service.js'

export async function transactionRuleRoutes(fastify: FastifyInstance) {
  const service = createTransactionRuleService(fastify.db)

  fastify.get('/transaction-rules', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.post('/transaction-rules', async (req, reply) => {
    const body = CreateTransactionRuleSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.post('/transaction-rules/match', async (req) => {
    const { description } = req.body as { description: string }
    const data = await service.matchTransaction(req.companyId, description)
    return { data }
  })

  fastify.delete('/transaction-rules/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id, req.companyId)
    return { data: { deleted: true } }
  })
}
