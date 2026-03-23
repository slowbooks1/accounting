import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createBillService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('bills')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const bill = await db
        .selectFrom('bills')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!bill) return null

      const lines = await db
        .selectFrom('bill_lines')
        .selectAll()
        .where('bill_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...bill, lines }
    },
  }
}

export type BillService = ReturnType<typeof createBillService>
