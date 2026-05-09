import type { FastifyInstance } from 'fastify'
import { CreateCustomerSchema, UpdateCustomerSchema } from '@slowbooks/shared'
import { createCustomerService } from '../services/customer.service.js'

export async function customerRoutes(fastify: FastifyInstance) {
  const service = createCustomerService(fastify.db)

  fastify.get('/customers', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/customers/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Customer not found' })
    return { data }
  })

  fastify.post('/customers', async (req, reply) => {
    const body = CreateCustomerSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/customers/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateCustomerSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })
}
