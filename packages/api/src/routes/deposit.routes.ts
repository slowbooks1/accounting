import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createDepositService } from '../services/deposit.service.js'

const DepositLineSchema = z.object({
  source_type: z.enum(['Payment', 'Other']).nullable().optional(),
  source_id: z.string().nullable().optional(),
  account_id: z.string().nullable().optional(),
  entity_type: z.enum(['Customer', 'Vendor']).nullable().optional(),
  entity_id: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  amount: z.number().positive(),
})

const CreateDepositSchema = z.object({
  bank_account_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().nullable().optional(),
  lines: z.array(DepositLineSchema).min(1),
})

export async function depositRoutes(fastify: FastifyInstance) {
  const service = createDepositService(fastify.db)

  fastify.get('/deposits', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/deposits/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Deposit not found' })
    return { data }
  })

  fastify.post('/deposits', async (req, reply) => {
    const body = CreateDepositSchema.parse(req.body)
    const data = await service.create(req.companyId, body.bank_account_id, body.txn_date, body.lines, body.memo ?? undefined)
    return reply.code(201).send({ data })
  })
}
