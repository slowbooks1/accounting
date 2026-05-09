import type { FastifyInstance } from 'fastify'
import { CreateLoanSchema } from '@slowbooks/shared'
import { createLoanService } from '../services/loan.service.js'

export async function loanRoutes(fastify: FastifyInstance) {
  const service = createLoanService(fastify.db)

  fastify.get('/loans', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/loans/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Loan not found' })
    return { data }
  })

  fastify.get('/loans/:id/schedule', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.getSchedule(id)
    return { data }
  })

  fastify.post('/loans', async (req, reply) => {
    const body = CreateLoanSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.post('/loans/:id/payments/:paymentNumber', async (req) => {
    const { id, paymentNumber } = req.params as { id: string; paymentNumber: string }
    const data = await service.recordPayment(id, req.companyId, Number(paymentNumber))
    return { data }
  })
}
