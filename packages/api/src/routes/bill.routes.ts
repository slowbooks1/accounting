import type { FastifyInstance } from 'fastify'
import { CreateBillSchema, UpdateBillSchema } from '@slowbooks/shared'
import { createBillService } from '../services/bill.service.js'

export async function billRoutes(fastify: FastifyInstance) {
  const service = createBillService(fastify.db)

  fastify.get('/bills', async (req) => {
    const { status } = req.query as { status?: string }
    const data = await service.list(req.companyId, status)
    return { data }
  })

  fastify.get('/bills/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Bill not found' })
    return { data }
  })

  fastify.post('/bills', async (req, reply) => {
    const body = CreateBillSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/bills/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateBillSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.post('/bills/:id/void', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.void_(id, req.companyId)
    return { data }
  })
}
