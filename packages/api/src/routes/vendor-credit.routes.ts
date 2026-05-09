import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createVendorCreditService } from '../services/vendor-credit.service.js'

const CreateVendorCreditSchema = z.object({
  vendor_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().nullable().optional(),
  ap_account_id: z.string().min(1),
  lines: z.array(z.object({
    line_type: z.enum(['Account', 'Item']).optional(),
    account_id: z.string().nullable().optional(),
    item_id: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    qty: z.number().nullable().optional(),
    amount: z.number(),
  })).min(1),
})

const ApplyToBillSchema = z.object({
  bill_id: z.string().min(1),
  amount: z.number().positive(),
})

export async function vendorCreditRoutes(fastify: FastifyInstance) {
  const service = createVendorCreditService(fastify.db)

  fastify.get('/vendor-credits', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/vendor-credits/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Vendor credit not found' })
    return { data }
  })

  fastify.post('/vendor-credits', async (req, reply) => {
    const body = CreateVendorCreditSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.post('/vendor-credits/:id/apply', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = ApplyToBillSchema.parse(req.body)
    const data = await service.applyToBill(id, req.companyId, body.bill_id, body.amount)
    return { data }
  })
}
