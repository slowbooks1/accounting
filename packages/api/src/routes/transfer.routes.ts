import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createTransferService } from '../services/transfer.service.js'

const CreateTransferSchema = z.object({
  from_account_id: z.string().min(1),
  to_account_id: z.string().min(1),
  amount: z.number().positive(),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().nullable().optional(),
})

export async function transferRoutes(fastify: FastifyInstance) {
  const service = createTransferService(fastify.db)

  fastify.get('/transfers', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.post('/transfers', async (req, reply) => {
    const body = CreateTransferSchema.parse(req.body)
    const data = await service.create(req.companyId, body.from_account_id, body.to_account_id, body.amount, body.txn_date, body.memo ?? undefined)
    return reply.code(201).send({ data })
  })
}
