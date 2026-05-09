import type { FastifyInstance } from 'fastify'
import { CreateAccountSchema, UpdateAccountSchema } from '@slowbooks/shared'
import { createAccountService } from '../services/account.service.js'

export async function accountRoutes(fastify: FastifyInstance) {
  const service = createAccountService(fastify.db)

  fastify.get('/accounts', async (req) => {
    const { type } = req.query as { type?: string }
    const data = await service.list(req.companyId, type)
    return { data }
  })

  fastify.get('/accounts/chart', async (req) => {
    const data = await service.getChartOfAccounts(req.companyId)
    return { data }
  })

  fastify.get('/accounts/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Account not found' })
    return { data }
  })

  fastify.post('/accounts', async (req, reply) => {
    const body = CreateAccountSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/accounts/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateAccountSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.post('/accounts/seed', async (req, reply) => {
    await service.seedDefaults(req.companyId)
    return reply.code(201).send({ data: { message: 'Default accounts created' } })
  })
}
