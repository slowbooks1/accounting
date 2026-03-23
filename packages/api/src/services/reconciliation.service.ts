import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createReconciliationService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('statement_date', 'desc')
        .execute()
    },
  }
}

export type ReconciliationService = ReturnType<typeof createReconciliationService>
