import type { FastifyInstance } from 'fastify'
import { createCustomerContactService } from '../services/customer-contact.service.js'

export async function customerContactRoutes(fastify: FastifyInstance) {
  const service = createCustomerContactService(fastify.db)

  fastify.get('/customers/:customerId/contacts', async (req) => {
    const { customerId } = req.params as { customerId: string }
    const data = await service.list(customerId)
    return { data }
  })

  fastify.post('/customers/:customerId/contacts', async (req, reply) => {
    const { customerId } = req.params as { customerId: string }
    const body = req.body as { name: string; email?: string; phone?: string; role?: string; is_primary?: number }
    const data = await service.create(req.companyId, customerId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/contacts/:id', async (req) => {
    const { id } = req.params as { id: string }
    const body = req.body as Partial<{ name: string; email: string; phone: string; role: string; is_primary: number }>
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.delete('/contacts/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id, req.companyId)
    return { data: { deleted: true } }
  })
}
