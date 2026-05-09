import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createLinkedTransactionService } from '../services/linked-transaction.service.js'

const CreateLinkSchema = z.object({
  txn_type_from: z.string().min(1),
  txn_id_from: z.string().min(1),
  txn_type_to: z.string().min(1),
  txn_id_to: z.string().min(1),
  link_type: z.string().nullable().optional(),
  amount: z.number().nullable().optional(),
})

export async function linkedTransactionRoutes(fastify: FastifyInstance) {
  const service = createLinkedTransactionService(fastify.db)

  fastify.get('/linked-transactions/:txnType/:txnId', async (req) => {
    const { txnType, txnId } = req.params as { txnType: string; txnId: string }
    const data = await service.getLinked(req.companyId, txnType, txnId)
    return { data }
  })

  fastify.post('/linked-transactions', async (req, reply) => {
    const body = CreateLinkSchema.parse(req.body)
    const data = await service.link(
      req.companyId,
      body.txn_type_from,
      body.txn_id_from,
      body.txn_type_to,
      body.txn_id_to,
      body.link_type ?? undefined,
      body.amount ?? undefined,
    )
    return reply.code(201).send({ data })
  })

  fastify.delete('/linked-transactions/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.unlink(req.companyId, id)
    return { data: { ok: true } }
  })
}
