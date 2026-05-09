import type { FastifyInstance } from 'fastify'
import { createCompanyUserService } from '../services/company-user.service.js'

export async function companyUserRoutes(fastify: FastifyInstance) {
  const service = createCompanyUserService(fastify.db)

  fastify.get('/company-users', async (req) => {
    const data = await service.listByCompany(req.companyId)
    return { data }
  })

  fastify.post('/company-users', async (req, reply) => {
    const { user_id, role } = req.body as { user_id: string; role: string }
    await service.addUser(req.companyId, user_id, role as 'owner')
    return reply.code(201).send({ data: { added: true } })
  })

  fastify.delete('/company-users/:userId', async (req) => {
    const { userId } = req.params as { userId: string }
    await service.removeUser(req.companyId, userId)
    return { data: { removed: true } }
  })
}
