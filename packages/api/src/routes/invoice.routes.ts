import type { FastifyInstance } from 'fastify'
import { CreateInvoiceSchema, UpdateInvoiceSchema } from '@slowbooks/shared'
import { createInvoiceService } from '../services/invoice.service.js'
import { createDocumentVaultService } from '../services/document-vault.service.js'

export async function invoiceRoutes(fastify: FastifyInstance) {
  const service = createInvoiceService(fastify.db)
  const vaultService = createDocumentVaultService(fastify.db)

  fastify.get('/invoices', async (req) => {
    const { status } = req.query as { status?: string }
    const data = await service.list(req.companyId, status)
    return { data }
  })

  fastify.get('/invoices/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) throw new Error('Invoice not found')
    return { data }
  })

  fastify.post('/invoices', async (req, reply) => {
    const body = CreateInvoiceSchema.parse(req.body)
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.patch('/invoices/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const body = UpdateInvoiceSchema.parse(req.body)
    const data = await service.update(id, req.companyId, body)
    return { data }
  })

  fastify.post('/invoices/:id/send', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.send(id, req.companyId)
    return { data }
  })

  fastify.post('/invoices/:id/void', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.void_(id, req.companyId)
    return { data }
  })

  fastify.get('/invoices/:id/view-event', async (req, reply) => {
    const { id } = req.params as { id: string }
    const ip = req.ip
    const ua = req.headers['user-agent']
    const data = await service.recordViewEvent(id, ip, ua)
    return { data }
  })

  fastify.get('/invoices/:id/pdf', async (req, reply) => {
    const { id } = req.params as { id: string }
    const frozenDoc = await vaultService.getFrozenPdf(id)
    if (!frozenDoc) {
      // Generate on-the-fly if no frozen version exists
      const invoice = await service.getById(id, req.companyId)
      if (!invoice) return reply.code(404).send({ error: 'Invoice not found' })
      const company = await fastify.db.selectFrom('company_info').selectAll().where('company_id', '=', req.companyId).executeTakeFirst()
      const customer = await fastify.db.selectFrom('customers').select('display_name').where('id', '=', invoice.customer_id).executeTakeFirst()
      const pdfBytes = await vaultService.generateInvoicePdf({
        doc_number: invoice.doc_number,
        customer_name: customer?.display_name ?? 'Customer',
        txn_date: invoice.txn_date,
        due_date: invoice.due_date,
        subtotal: invoice.subtotal,
        tax_amount: invoice.tax_amount,
        total: invoice.total,
        balance_due: invoice.balance_due,
        memo: invoice.memo,
        lines: invoice.lines.map(l => ({
          description: l.description,
          qty: l.qty ?? null,
          unit_price: l.unit_price ?? null,
          amount: l.amount,
        })),
        company: {
          legal_name: company?.legal_name ?? 'Company',
          address_line1: company?.address_line1 ?? null,
          city: company?.city ?? null,
          state: company?.state ?? null,
          zip: company?.zip ?? null,
          phone: company?.phone ?? null,
          email: company?.email ?? null,
        },
      })
      reply.header('Content-Type', 'application/pdf')
      reply.header('Content-Disposition', 'inline; filename="' + invoice.doc_number + '.pdf"')
      return reply.send(Buffer.from(pdfBytes))
    }
    // Try to read stored PDF from filesystem
    const pdfBytes = await vaultService.getPdfBytes(frozenDoc.id)
    if (pdfBytes) {
      reply.header('Content-Type', 'application/pdf')
      reply.header('Content-Disposition', 'inline; filename="' + frozenDoc.file_name + '"')
      return reply.send(Buffer.from(pdfBytes))
    }
    // Fallback: return metadata
    return reply.code(200).send({ data: frozenDoc })
  })
}
