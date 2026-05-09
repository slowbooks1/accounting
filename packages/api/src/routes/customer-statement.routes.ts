import type { FastifyInstance } from 'fastify'
import { createCustomerStatementService } from '../services/customer-statement.service.js'

export async function customerStatementRoutes(fastify: FastifyInstance) {
  const service = createCustomerStatementService(fastify.db)

  fastify.get('/customers/:customerId/statement', async (req) => {
    const { customerId } = req.params as { customerId: string }
    const { from, to } = req.query as { from: string; to: string }
    const data = await service.generate(req.companyId, customerId, from, to)
    return { data }
  })

  fastify.post('/customers/:customerId/statement/send', async (req, reply) => {
    const { customerId } = req.params as { customerId: string }
    const { from, to } = req.body as { from: string; to: string }
    const id = await service.logSend(req.companyId, customerId, from, to)
    return reply.code(201).send({ data: { id, sent: true } })
  })

  fastify.get('/customer-statements', async (req) => {
    const data = await service.listSent(req.companyId)
    return { data }
  })

  fastify.get('/customers/:customerId/statement/pdf', async (req, reply) => {
    const { customerId } = req.params as { customerId: string }
    const { from, to } = req.query as { from: string; to: string }
    const pdfBytes = await service.generatePdf(req.companyId, customerId, from, to)
    reply.header('Content-Type', 'application/pdf')
    reply.header('Content-Disposition', 'inline; filename="statement.pdf"')
    return reply.send(Buffer.from(pdfBytes))
  })
}
