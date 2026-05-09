import type { FastifyInstance } from 'fastify'
import { createEstimateDepositService } from '../services/estimate-deposit.service.js'

export async function estimateDepositRoutes(fastify: FastifyInstance) {
  const service = createEstimateDepositService(fastify.db)

  fastify.get('/estimates/:estimateId/deposits', async (req) => {
    const { estimateId } = req.params as { estimateId: string }
    const data = await service.getDeposits(estimateId)
    return { data }
  })

  fastify.get('/estimates/:estimateId/deposit-status', async (req) => {
    const { estimateId } = req.params as { estimateId: string }
    const data = await service.getDepositStatus(estimateId)
    return { data }
  })

  fastify.post('/estimates/:estimateId/deposit-payment', async (req, reply) => {
    const { estimateId } = req.params as { estimateId: string }
    const { amount, bank_account_id, txn_date } = req.body as { amount: number; bank_account_id: string; txn_date: string }
    const data = await service.recordPayment(req.companyId, estimateId, amount, bank_account_id, txn_date)
    return reply.code(201).send({ data })
  })
}
