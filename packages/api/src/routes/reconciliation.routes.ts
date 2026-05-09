import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createReconciliationService } from '../services/reconciliation.service.js'

const StartReconSchema = z.object({
  account_id: z.string().min(1),
  statement_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  beginning_balance: z.number(),
  ending_balance: z.number(),
})

const AddItemSchema = z.object({
  txn_type: z.string().min(1),
  txn_id: z.string().min(1),
  amount: z.number(),
})

export async function reconciliationRoutes(fastify: FastifyInstance) {
  const service = createReconciliationService(fastify.db)

  fastify.get('/reconciliations', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/reconciliations/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Reconciliation not found' })
    return { data }
  })

  fastify.post('/reconciliations/start', async (req, reply) => {
    const body = StartReconSchema.parse(req.body)
    const data = await service.start(req.companyId, body.account_id, body.statement_date, body.beginning_balance, body.ending_balance)
    return reply.code(201).send({ data })
  })

  fastify.post('/reconciliations/:id/items', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = AddItemSchema.parse(req.body)
    const data = await service.addItem(id, req.companyId, body.txn_type, body.txn_id, body.amount)
    return reply.code(201).send({ data })
  })

  fastify.delete('/reconciliations/:id/items/:itemId', async (req) => {
    const { id, itemId } = req.params as { id: string; itemId: string }
    const data = await service.removeItem(id, req.companyId, itemId)
    return { data }
  })

  fastify.get('/reconciliations/:id/progress', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.getProgress(id, req.companyId)
    return { data }
  })

  fastify.post('/reconciliations/:id/confirm', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.confirm(id, req.companyId)
    return { data }
  })

  fastify.get('/reconciliations/unreconciled/:accountId', async (req) => {
    const { accountId } = req.params as { accountId: string }
    const data = await service.getUnreconciled(req.companyId, accountId)
    return { data }
  })
}
