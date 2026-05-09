import { type Kysely, sql } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'
import { createDocumentVaultService } from './document-vault.service.js'
import { createAuditLogService } from './audit-log.service.js'

type InvoiceStatus = 'Draft' | 'Sent' | 'PartiallyPaid' | 'Paid' | 'Voided' | 'Overdue'

interface InvoiceLine {
  line_type?: 'Item' | 'Account' | 'Subtotal' | 'Discount' | 'Description'
  item_id?: string | null
  account_id?: string | null
  description?: string | null
  qty?: number | null
  unit_price?: number | null
  amount: number
  tax_code_id?: string | null
  class_id?: string | null
}

interface CreateInvoiceInput {
  customer_id: string
  issue_date: string
  due_date: string
  terms?: string | null
  memo?: string | null
  tax_rate?: number
  ar_account_id: string
  lines: InvoiceLine[]
  class_id?: string | null
  po_number?: string | null
  currency_code?: string
}

interface UpdateInvoiceInput {
  customer_id?: string
  due_date?: string
  terms?: string | null
  memo?: string | null
  tax_rate?: number
  lines?: InvoiceLine[]
  po_number?: string | null
}

export function createInvoiceService(db: Kysely<DB>) {
  const journalService = createJournalService(db)
  const vaultService = createDocumentVaultService(db)
  const auditLog = createAuditLogService(db)

  async function getNextDocNumber(companyId: string): Promise<string> {
    const info = await db
      .selectFrom('company_info')
      .select(['invoice_prefix', 'next_invoice_num'])
      .where('company_id', '=', companyId)
      .executeTakeFirst()

    const prefix = info?.invoice_prefix ?? 'INV-'
    const num = info?.next_invoice_num ?? 1

    if (info) {
      await db
        .updateTable('company_info')
        .set({ next_invoice_num: num + 1 })
        .where('company_id', '=', companyId)
        .execute()
    }

    return `${prefix}${String(num).padStart(4, '0')}`
  }

  function round2(n: number): number {
    return Math.round(n * 100) / 100
  }

  return {
    async list(companyId: string, status?: string) {
      let query = db
        .selectFrom('invoices')
        .leftJoin('customers', 'customers.id', 'invoices.customer_id')
        .selectAll('invoices').select(['invoices.doc_number as invoice_number', 'invoices.total as total_amount'])
        .select(sql`(SELECT COUNT(*) FROM invoice_view_events WHERE invoice_view_events.invoice_id = invoices.id)`.as('view_count'))
        .select('customers.display_name as customer_name')
        .where('invoices.company_id', '=', companyId)
        .orderBy('invoices.txn_date', 'desc')

      if (status) {
        query = query.where('invoices.status', '=', status as InvoiceStatus)
      }

      return query.execute()
    },

    async getById(id: string, companyId: string) {
      const invoice = await db
        .selectFrom('invoices')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!invoice) return null

      const lines = await db
        .selectFrom('invoice_lines')
        .selectAll()
        .where('invoice_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...invoice, lines }
    },

    async create(companyId: string, input: CreateInvoiceInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const docNumber = await getNextDocNumber(companyId)

      const subtotal = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
      const taxRate = input.tax_rate ?? 0
      const taxAmount = round2(subtotal * (taxRate / 100))
      const total = round2(subtotal + taxAmount)

      await db
        .insertInto('invoices')
        .values({
          id,
          company_id: companyId,
          doc_number: docNumber,
          customer_id: input.customer_id,
          class_id: input.class_id ?? null,
          txn_date: input.issue_date,
          due_date: input.due_date,
          terms_id: null,
          ship_date: null,
          ship_method_id: null,
          ship_to_addr: null,
          subtotal,
          discount_pct: null,
          discount_amount: null,
          tax_amount: taxAmount,
          total,
          balance_due: total,
          status: 'Draft',
          po_number: input.po_number ?? null,
          sales_rep: null,
          memo: input.memo ?? null,
          private_note: null,
          ar_account_id: input.ar_account_id,
          tax_code_id: null,
          sent_at: null,
          voided_at: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('invoice_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            invoice_id: id,
            line_num: i + 1,
            line_type: line.line_type ?? 'Item',
            item_id: line.item_id ?? null,
            account_id: line.account_id ?? null,
            description: line.description ?? null,
            qty: line.qty ?? null,
            unit_price: line.unit_price != null ? round2(line.unit_price) : null,
            amount: round2(line.amount),
            tax_code_id: line.tax_code_id ?? null,
            class_id: line.class_id ?? null,
          })
          .execute()
      }

      // Create journal entry: Dr A/R, Cr Income
      const incomeAccountId = input.lines[0]?.account_id
      if (incomeAccountId) {
        const jeLines: Array<{
          account_id: string
          type: 'Debit' | 'Credit'
          amount: number
          description: string
          entity_type: 'Customer'
          entity_id: string
        }> = [
          {
            account_id: input.ar_account_id,
            type: 'Debit',
            amount: total,
            description: `Invoice ${docNumber}`,
            entity_type: 'Customer',
            entity_id: input.customer_id,
          },
        ]

        for (const line of input.lines) {
          if (line.account_id) {
            jeLines.push({
              account_id: line.account_id,
              type: 'Credit',
              amount: round2(line.amount),
              description: line.description ?? `Invoice ${docNumber}`,
              entity_type: 'Customer',
              entity_id: input.customer_id,
            })
          }
        }

        if (taxAmount > 0) {
          jeLines.push({
            account_id: input.ar_account_id,
            type: 'Credit',
            amount: round2(taxAmount),
            description: `Tax on Invoice ${docNumber}`,
            entity_type: 'Customer',
            entity_id: input.customer_id,
          })
        }

        // Adjust debit to match total credits
        const totalCredits = jeLines
          .filter(l => l.type === 'Credit')
          .reduce((sum, l) => sum + l.amount, 0)
        jeLines[0].amount = round2(totalCredits)

        await journalService.create({
          company_id: companyId,
          txn_date: input.issue_date,
          memo: `Invoice ${docNumber}`,
          source_type: 'Invoice',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      await auditLog.log('Invoice', id, 'INSERT', { newValues: { doc_number: docNumber, total, customer_id: input.customer_id } })
      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: UpdateInvoiceInput) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Invoice not found')
      if (existing.status !== 'Draft') {
        throw new Error('Only draft invoices can be edited')
      }

      const now = new Date().toISOString()
      const updates: Record<string, unknown> = { updated_at: now }

      if (input.customer_id !== undefined) updates.customer_id = input.customer_id
      if (input.due_date !== undefined) updates.due_date = input.due_date
      if (input.memo !== undefined) updates.memo = input.memo
      if (input.po_number !== undefined) updates.po_number = input.po_number

      if (input.lines) {
        // Delete old lines
        await db
          .deleteFrom('invoice_lines')
          .where('invoice_id', '=', id)
          .execute()

        const subtotal = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
        const taxRate = input.tax_rate ?? 0
        const taxAmount = round2(subtotal * (taxRate / 100))
        const total = round2(subtotal + taxAmount)

        updates.subtotal = subtotal
        updates.tax_amount = taxAmount
        updates.total = total
        updates.balance_due = total

        for (let i = 0; i < input.lines.length; i++) {
          const line = input.lines[i]
          await db
            .insertInto('invoice_lines')
            .values({
              id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
              invoice_id: id,
              line_num: i + 1,
              line_type: line.line_type ?? 'Item',
              item_id: line.item_id ?? null,
              account_id: line.account_id ?? null,
              description: line.description ?? null,
              qty: line.qty ?? null,
              unit_price: line.unit_price != null ? round2(line.unit_price) : null,
              amount: round2(line.amount),
              tax_code_id: line.tax_code_id ?? null,
              class_id: line.class_id ?? null,
            })
            .execute()
        }
      }

      await db
        .updateTable('invoices')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async send(id: string, companyId: string) {
      const invoice = await this.getById(id, companyId)
      if (!invoice) throw new Error('Invoice not found')
      if (invoice.status === 'Voided') throw new Error('Cannot send a voided invoice')
      if (invoice.status === 'Paid') throw new Error('Cannot send a paid invoice')

      const now = new Date().toISOString()

      await db
        .updateTable('invoices')
        .set({
          status: 'Sent',
          sent_at: now,
          updated_at: now,
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      // Generate frozen PDF
      const company = await db.selectFrom('company_info').selectAll().where('company_id', '=', companyId).executeTakeFirst()
      const customer = await db.selectFrom('customers').select('display_name').where('id', '=', invoice.customer_id).executeTakeFirst()
      const vaultId = await vaultService.storeInvoicePdf(companyId, id, {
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

      // Log the send
      await db
        .insertInto('invoice_send_log')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          invoice_id: id,
          company_id: companyId,
          sent_to_emails: '',
          sent_at: now,
          sent_by_user_id: null,
          method: 'email',
          document_vault_id: vaultId,
          notes: null,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async void_(id: string, companyId: string) {
      const invoice = await this.getById(id, companyId)
      if (!invoice) throw new Error('Invoice not found')
      if (invoice.status === 'Voided') throw new Error('Invoice is already voided')

      const now = new Date().toISOString()

      // Create reversing JE if there's a balance
      if (invoice.balance_due > 0 && invoice.ar_account_id) {
        const reversalLines = []
        for (const line of invoice.lines) {
          if (line.account_id) {
            reversalLines.push({
              account_id: line.account_id,
              type: 'Debit' as const,
              amount: round2(line.amount),
              description: `Void Invoice ${invoice.doc_number}`,
              entity_type: 'Customer' as const,
              entity_id: invoice.customer_id,
            })
          }
        }

        const totalDebits = reversalLines.reduce((sum, l) => sum + l.amount, 0)
        reversalLines.push({
          account_id: invoice.ar_account_id,
          type: 'Credit' as const,
          amount: round2(totalDebits),
          description: `Void Invoice ${invoice.doc_number}`,
          entity_type: 'Customer' as const,
          entity_id: invoice.customer_id,
        })

        if (reversalLines.length >= 2) {
          await journalService.create({
            company_id: companyId,
            txn_date: now.split('T')[0],
            memo: `Void Invoice ${invoice.doc_number}`,
            source_type: 'Invoice',
            source_id: id,
            lines: reversalLines.filter(l => l.amount > 0),
          })
        }
      }

      await db
        .updateTable('invoices')
        .set({
          status: 'Voided',
          balance_due: 0,
          voided_at: now,
          updated_at: now,
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      await auditLog.log('Invoice', id, 'UPDATE', { changedFields: ['status'], oldValues: { status: invoice.status }, newValues: { status: 'Voided' } })
      return this.getById(id, companyId)
    },

    async recordViewEvent(invoiceId: string, ip?: string, userAgent?: string, deviceType?: 'desktop' | 'mobile' | 'tablet') {
      const invoice = await db
        .selectFrom('invoices')
        .select(['id', 'status'])
        .where('id', '=', invoiceId)
        .executeTakeFirst()
      if (!invoice) throw new Error('Invoice not found')

      await db
        .insertInto('invoice_view_events')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          invoice_id: invoiceId,
          viewed_at: new Date().toISOString(),
          ip_address: ip ?? null,
          user_agent: userAgent ?? null,
          device_type: deviceType ?? null,
        })
        .execute()

      // Update status to show it's been opened (only if currently Sent)
      if (invoice.status === 'Sent') {
        await db
          .updateTable('invoices')
          .set({ status: 'Sent', updated_at: new Date().toISOString() })
          .where('id', '=', invoiceId)
          .execute()
      }

      return { recorded: true }
    },

    async updateBalanceDue(id: string, companyId: string, amountPaid: number) {
      const invoice = await db
        .selectFrom('invoices')
        .select(['id', 'balance_due', 'total'])
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!invoice) throw new Error('Invoice not found')

      const newBalance = round2(invoice.balance_due - amountPaid)
      let newStatus: InvoiceStatus = 'PartiallyPaid'
      if (newBalance <= 0) newStatus = 'Paid'

      await db
        .updateTable('invoices')
        .set({
          balance_due: Math.max(0, newBalance),
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
    },
  }
}

export type InvoiceService = ReturnType<typeof createInvoiceService>
