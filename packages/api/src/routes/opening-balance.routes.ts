import type { FastifyInstance } from 'fastify'
import { OpeningBalanceBatchSchema } from '@slowbooks/shared'
import { createOpeningBalanceService } from '../services/opening-balance.service.js'

export async function openingBalanceRoutes(fastify: FastifyInstance) {
  const service = createOpeningBalanceService(fastify.db)

  fastify.get('/opening-balances', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.post('/opening-balances', async (req, reply) => {
    const body = req.body as { account_id: string; balance: number; balance_date: string; notes?: string | null }
    const id = await service.upsert(req.companyId, body)
    return reply.code(201).send({ data: { id } })
  })

  fastify.post('/opening-balances/batch', async (req, reply) => {
    const { entries } = OpeningBalanceBatchSchema.parse(req.body)
    const ids = await service.saveBatch(req.companyId, entries)
    return reply.code(201).send({ data: { ids } })
  })

  fastify.delete('/opening-balances/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    await service.deleteEntry(id, req.companyId)
    return reply.code(200).send({ data: { deleted: true } })
  })

  fastify.post('/opening-balances/convert', async (req, reply) => {
    const data = await service.convertToJournalEntries(req.companyId)
    return { data }
  })
}
