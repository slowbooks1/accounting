import type { FastifyInstance } from 'fastify'
import { CreateProcessorProfileSchema } from '@slowbooks/shared'
import { createProcessorProfileService } from '../services/processor-profile.service.js'

export async function processorProfileRoutes(fastify: FastifyInstance) {
  const service = createProcessorProfileService(fastify.db)

  fastify.get('/processor-profiles', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/processor-profiles/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Profile not found' })
    return { data }
  })

  fastify.post('/processor-profiles', async (req, reply) => {
    const body = CreateProcessorProfileSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/processor-profiles/:id', async (req) => {
    const { id } = req.params as { id: string }
    const body = req.body as Partial<{ name: string; fee_pct: number; fee_flat: number; fee_account_id: string | null }>
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.post('/processor-profiles/calculate-fee', async (req) => {
    const { amount, profile_id } = req.body as { amount: number; profile_id: string }
    const profile = await service.getById(profile_id, req.companyId)
    if (!profile) return { data: { gross: amount, fee: 0, net: amount } }
    const data = service.calculateFee(amount, profile.fee_pct, profile.fee_flat)
    return { data }
  })
}
