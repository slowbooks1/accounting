import type { FastifyInstance } from 'fastify'
import { CreateVendorSchema, UpdateVendorSchema } from '@slowbooks/shared'
import { createVendorService } from '../services/vendor.service.js'

export async function vendorRoutes(fastify: FastifyInstance) {
  const service = createVendorService(fastify.db)

  fastify.get('/vendors', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/vendors/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Vendor not found' })
    return { data }
  })

  fastify.post('/vendors', async (req, reply) => {
    const body = CreateVendorSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/vendors/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateVendorSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })
}
