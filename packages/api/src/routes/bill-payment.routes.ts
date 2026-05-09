import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createBillPaymentService } from '../services/bill-payment.service.js'

const CreateBillPaymentSchema = z.object({
  vendor_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bank_account_id: z.string().min(1),
  payment_method_id: z.string().nullable().optional(),
  check_number: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  ap_account_id: z.string().min(1),
  lines: z.array(z.object({
    bill_id: z.string().min(1),
    amount: z.number().positive(),
  })).min(1),
})

export async function billPaymentRoutes(fastify: FastifyInstance) {
  const service = createBillPaymentService(fastify.db)

  fastify.get('/bill-payments', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/bill-payments/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Bill payment not found' })
    return { data }
  })

  fastify.post('/bill-payments', async (req, reply) => {
    const body = CreateBillPaymentSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })
}
