import type { FastifyInstance } from 'fastify'
import { createFxService } from '../services/fx.service.js'

export async function fxRoutes(fastify: FastifyInstance) {
  const service = createFxService(fastify.db)

  fastify.get('/fx-rates', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/fx-rates/lookup', async (req) => {
    const { from, to, date } = req.query as { from: string; to: string; date: string }
    const data = await service.getRate(req.companyId, from, to, date)
    return { data: data ?? null }
  })

  fastify.post('/fx-rates', async (req, reply) => {
    const { from_currency, to_currency, date, rate } = req.body as { from_currency: string; to_currency: string; date: string; rate: number }
    const id = await service.setRate(req.companyId, from_currency, to_currency, date, rate)
    return reply.code(201).send({ data: { id } })
  })
}
