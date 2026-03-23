import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createInvoiceService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('invoices')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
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
  }
}

export type InvoiceService = ReturnType<typeof createInvoiceService>
