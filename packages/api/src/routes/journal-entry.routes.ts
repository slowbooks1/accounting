import type { FastifyInstance } from 'fastify'
import { CreateJournalEntrySchema } from '@slowbooks/shared'
import { createJournalService } from '../services/journal.service.js'

export async function journalEntryRoutes(fastify: FastifyInstance) {
  const service = createJournalService(fastify.db)

  fastify.get('/journal-entries', async (req, reply) => {
    const entries = await service.list(req.companyId)
    return reply.send({ data: entries })
  })

  fastify.post('/journal-entries', async (req, reply) => {
    const body = CreateJournalEntrySchema.parse(req.body)
    const id = await service.create({
      company_id: req.companyId,
      txn_date: body.txn_date,
      memo: body.memo,
      lines: body.lines,
    })
    return reply.code(201).send({ data: { id } })
  })
}
