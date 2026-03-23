import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createPaymentService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('payments')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },
  }
}

export type PaymentService = ReturnType<typeof createPaymentService>
