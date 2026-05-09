import type { FastifyInstance } from 'fastify'
import { CreateRecurringTemplateSchema } from '@slowbooks/shared'
import { createRecurringService } from '../services/recurring.service.js'

export async function recurringRoutes(fastify: FastifyInstance) {
  const service = createRecurringService(fastify.db)

  fastify.get('/recurring', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/recurring/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Recurring template not found' })
    return { data }
  })

  fastify.get('/recurring/due', async (req) => {
    const { as_of } = req.query as { as_of?: string }
    const data = await service.listDue(req.companyId, as_of ?? new Date().toISOString().split('T')[0])
    return { data }
  })

  fastify.post('/recurring', async (req, reply) => {
    const body = CreateRecurringTemplateSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.post('/recurring/:id/pause', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.pause(id, req.companyId)
    return { data }
  })

  fastify.post('/recurring/:id/resume', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.resume(id, req.companyId)
    return { data }
  })

  fastify.post('/recurring/:id/execute', async (req) => {
    const { id } = req.params as { id: string }
    const txnId = await service.execute(id, req.companyId)
    return { data: { txn_id: txnId } }
  })

  fastify.get('/recurring/:id/history', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.getHistory(id)
    return { data }
  })
}
