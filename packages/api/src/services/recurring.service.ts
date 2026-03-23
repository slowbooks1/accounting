import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createRecurringService(db: Kysely<DB>) {
  return {
    async listDue(companyId: string, asOf: string) {
      return db
        .selectFrom('recurring_templates')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('status', '=', 'active')
        .where('next_due_date', '<=', asOf)
        .execute()
    },
  }
}

export type RecurringService = ReturnType<typeof createRecurringService>
