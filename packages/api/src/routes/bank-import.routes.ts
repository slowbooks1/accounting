import type { FastifyInstance } from 'fastify'
import { BankImportParseSchema, BankImportExecuteSchema } from '@slowbooks/shared'
import { createBankImportService } from '../services/bank-import.service.js'

export async function bankImportRoutes(fastify: FastifyInstance) {
  const service = createBankImportService(fastify.db)

  fastify.get('/bank-imports', async (req) => {
    const data = await service.listImports(req.companyId)
    return { data }
  })

  fastify.post('/bank-imports/parse', async (req) => {
    const { csv_text, mapping } = BankImportParseSchema.parse(req.body)
    const rows = service.parseCsv(csv_text, mapping)
    return { data: { rows, count: rows.length } }
  })

  fastify.post('/bank-imports', async (req, reply) => {
    const body = BankImportExecuteSchema.parse(req.body)
    const rows = service.parseCsv(body.csv_text, body.mapping)
    const data = await service.importRows(
      req.companyId, body.account_id, body.file_name, rows,
      body.uncategorized_account_id, body.statement_from, body.statement_to,
    )
    return reply.code(201).send({ data })
  })

  fastify.post('/bank-imports/:id/rollback', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.rollback(id, req.companyId)
    return { data }
  })
}
