import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createOwnerTransactionService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('owner_transactions')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
    },
  }
}

export type OwnerTransactionService = ReturnType<typeof createOwnerTransactionService>
