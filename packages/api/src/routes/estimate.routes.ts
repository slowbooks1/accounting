import type { FastifyInstance } from 'fastify'
import { CreateEstimateSchema, UpdateEstimateSchema } from '@slowbooks/shared'
import { createEstimateService } from '../services/estimate.service.js'

export async function estimateRoutes(fastify: FastifyInstance) {
  const service = createEstimateService(fastify.db)

  fastify.get('/estimates', async (req) => {
    const { status } = req.query as { status?: string }
    const data = await service.list(req.companyId, status)
    return { data }
  })

  fastify.get('/estimates/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Estimate not found' })
    return { data }
  })

  fastify.post('/estimates', async (req, reply) => {
    const body = CreateEstimateSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/estimates/:id', async (req) => {
    const { id } = req.params as { id: string }
    const body = UpdateEstimateSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.post('/estimates/:id/send', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.send(id, req.companyId)
    return { data }
  })

  fastify.post('/estimates/:id/accept', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.accept(id, req.companyId)
    return { data }
  })

  fastify.post('/estimates/:id/reject', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.reject(id, req.companyId)
    return { data }
  })

  fastify.post('/estimates/:id/convert', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = req.body as { ar_account_id?: string }
    let arId = body.ar_account_id
    if (!arId) {
      const arAcct = await fastify.db.selectFrom('accounts').select('id').where('company_id', '=', req.companyId).where('name', 'like', '%Accounts Receivable%').executeTakeFirst()
      arId = arAcct?.id ?? ''
    }
    const data = await service.convertToInvoice(id, req.companyId, arId)
    return reply.code(201).send({ data })
  })

  fastify.post('/estimates/:id/deposit', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = req.body as {
      amount: number
      payment_date: string
      payment_method?: string
      ref_number?: string
      deposit_account_id: string
    }
    const data = await service.recordDepositPayment(id, req.companyId, body)
    return reply.code(201).send({ data })
  })
}
