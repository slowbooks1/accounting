import type { FastifyInstance } from 'fastify'
import { CreatePaymentSchema } from '@slowbooks/shared'
import { createPaymentService } from '../services/payment.service.js'

export async function paymentRoutes(fastify: FastifyInstance) {
  const service = createPaymentService(fastify.db)

  fastify.get('/payments', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/payments/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Payment not found' })
    return { data }
  })

  fastify.post('/payments', async (req, reply) => {
    const body = CreatePaymentSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })
}
