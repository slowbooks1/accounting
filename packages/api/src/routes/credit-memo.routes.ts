import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createCreditMemoService } from '../services/credit-memo.service.js'

const CreateCreditMemoSchema = z.object({
  customer_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().nullable().optional(),
  ar_account_id: z.string().min(1),
  lines: z.array(z.object({
    line_type: z.enum(['Item', 'Account', 'Description']).optional(),
    item_id: z.string().nullable().optional(),
    account_id: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    qty: z.number().nullable().optional(),
    unit_price: z.number().nullable().optional(),
    amount: z.number(),
  })).min(1),
})

const ApplyCreditSchema = z.object({
  invoice_id: z.string().min(1),
  amount: z.number().positive(),
})

export async function creditMemoRoutes(fastify: FastifyInstance) {
  const service = createCreditMemoService(fastify.db)

  fastify.get('/credit-memos', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/credit-memos/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Credit memo not found' })
    return { data }
  })

  fastify.post('/credit-memos', async (req, reply) => {
    const body = CreateCreditMemoSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.post('/credit-memos/:id/apply', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = ApplyCreditSchema.parse(req.body)
    const data = await service.applyToInvoice(id, req.companyId, body.invoice_id, body.amount)
    return { data }
  })
}
