import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { sql } from 'kysely'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

function round2(n: number): number { return Math.round(n * 100) / 100 }
function fmtMoney(n: number): string { return '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }

export function createCustomerStatementService(db: Kysely<DB>) {
  return {
    async generate(companyId: string, customerId: string, periodStart: string, periodEnd: string) {
      const customer = await db.selectFrom('customers').selectAll()
        .where('id', '=', customerId).where('company_id', '=', companyId).executeTakeFirst()
      if (!customer) throw new Error('Customer not found')

      const invoices = await db.selectFrom('invoices')
        .select(['id', 'doc_number', 'txn_date', 'due_date', 'total', 'balance_due', 'status'])
        .where('customer_id', '=', customerId).where('company_id', '=', companyId)
        .where('txn_date', '>=', periodStart).where('txn_date', '<=', periodEnd)
        .where('status', '!=', 'Voided')
        .orderBy('txn_date').execute()

      const payments = await db.selectFrom('payments')
        .select(['id', 'txn_date', 'total_amount', 'ref_number'])
        .where('customer_id', '=', customerId).where('company_id', '=', companyId)
        .where('txn_date', '>=', periodStart).where('txn_date', '<=', periodEnd)
        .orderBy('txn_date').execute()

      const credits = await db.selectFrom('credit_memos')
        .select(['id', 'doc_number', 'txn_date', 'total', 'remaining_credit', 'status'])
        .where('customer_id', '=', customerId).where('company_id', '=', companyId)
        .where('txn_date', '>=', periodStart).where('txn_date', '<=', periodEnd)
        .where('status', '!=', 'Voided')
        .orderBy('txn_date').execute()

      const totalInvoiced = round2(invoices.reduce((s, i) => s + i.total, 0))
      const totalPaid = round2(payments.reduce((s, p) => s + p.total_amount, 0))
      const totalCredits = round2(credits.reduce((s, c) => s + c.total, 0))
      const currentBalance = round2(invoices.reduce((s, i) => s + i.balance_due, 0))

      return {
        customer: { id: customer.id, display_name: customer.display_name, email: customer.email },
        period: { from: periodStart, to: periodEnd },
        invoices, payments, credits,
        summary: { total_invoiced: totalInvoiced, total_paid: totalPaid, total_credits: totalCredits, current_balance: currentBalance },
      }
    },

    async generatePdf(companyId: string, customerId: string, periodStart: string, periodEnd: string): Promise<Uint8Array> {
      const data = await this.generate(companyId, customerId, periodStart, periodEnd)
      const company = await db.selectFrom('company_info').selectAll().where('company_id', '=', companyId).executeTakeFirst()

      const doc = await PDFDocument.create()
      const page = doc.addPage([612, 792])
      const font = await doc.embedFont(StandardFonts.Helvetica)
      const bold = await doc.embedFont(StandardFonts.HelveticaBold)
      const { height } = page.getSize()
      const gray = rgb(0.4, 0.4, 0.4)
      const black = rgb(0, 0, 0)
      let y = height - 50

      page.drawText(company?.legal_name ?? 'Company', { x: 50, y, font: bold, size: 16, color: black })
      y -= 20
      page.drawText('ACCOUNT STATEMENT', { x: 400, y: height - 50, font: bold, size: 18, color: black })
      page.drawText(periodStart + ' to ' + periodEnd, { x: 400, y: height - 68, font, size: 10, color: gray })

      y -= 10
      page.drawText('Bill To: ' + data.customer.display_name, { x: 50, y, font: bold, size: 12, color: black })
      y -= 30

      page.drawText('Total Invoiced: ' + fmtMoney(data.summary.total_invoiced), { x: 50, y, font, size: 10, color: black })
      page.drawText('Total Paid: ' + fmtMoney(data.summary.total_paid), { x: 250, y, font, size: 10, color: black })
      y -= 16
      page.drawText('Total Credits: ' + fmtMoney(data.summary.total_credits), { x: 50, y, font, size: 10, color: black })
      page.drawText('Balance Due: ' + fmtMoney(data.summary.current_balance), { x: 250, y, font: bold, size: 12, color: rgb(0.8, 0, 0) })
      y -= 30

      if (data.invoices.length > 0) {
        page.drawText('Invoices', { x: 50, y, font: bold, size: 11, color: black })
        y -= 16
        page.drawRectangle({ x: 50, y: y - 2, width: 512, height: 16, color: rgb(0.95, 0.95, 0.95) })
        page.drawText('Invoice', { x: 55, y: y + 2, font: bold, size: 8, color: black })
        page.drawText('Date', { x: 160, y: y + 2, font: bold, size: 8, color: black })
        page.drawText('Due', { x: 260, y: y + 2, font: bold, size: 8, color: black })
        page.drawText('Total', { x: 360, y: y + 2, font: bold, size: 8, color: black })
        page.drawText('Balance', { x: 460, y: y + 2, font: bold, size: 8, color: black })
        y -= 16
        for (const inv of data.invoices) {
          if (y < 80) break
          page.drawText(inv.doc_number, { x: 55, y, font, size: 8, color: black })
          page.drawText(inv.txn_date, { x: 160, y, font, size: 8, color: black })
          page.drawText(inv.due_date ?? '-', { x: 260, y, font, size: 8, color: black })
          page.drawText(fmtMoney(inv.total), { x: 360, y, font, size: 8, color: black })
          page.drawText(fmtMoney(inv.balance_due), { x: 460, y, font, size: 8, color: black })
          y -= 14
        }
        y -= 10
      }

      if (data.payments.length > 0) {
        page.drawText('Payments Received', { x: 50, y, font: bold, size: 11, color: black })
        y -= 16
        for (const pay of data.payments) {
          if (y < 80) break
          const line = pay.txn_date + '  ' + fmtMoney(pay.total_amount) + (pay.ref_number ? '  Ref: ' + pay.ref_number : '')
          page.drawText(line, { x: 55, y, font, size: 8, color: black })
          y -= 14
        }
      }

      page.drawText('Generated by SlowBooks', { x: 50, y: 30, font, size: 7, color: gray })
      return doc.save()
    },

    async logSend(companyId: string, customerId: string, periodStart: string, periodEnd: string) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      await db.insertInto('customer_statements').values({
        id, company_id: companyId, customer_id: customerId,
        period_start: periodStart, period_end: periodEnd,
        total_invoiced: 0, total_paid: 0, total_credits: 0, balance_due: 0,
        sent_at: now, to_email: '', pdf_path: null, pdf_hash: null,
        created_at: now,
      }).execute()
      return id
    },

    async listSent(companyId: string, customerId?: string) {
      let query = db.selectFrom('customer_statements')
        .leftJoin('customers', 'customers.id', 'customer_statements.customer_id')
        .selectAll('customer_statements')
        .select('customers.display_name as customer_name')
        .where('customer_statements.company_id', '=', companyId)
        .orderBy('customer_statements.sent_at', 'desc')
      if (customerId) query = query.where('customer_statements.customer_id', '=', customerId)
      return query.execute()
    },
  }
}
export type CustomerStatementService = ReturnType<typeof createCustomerStatementService>
