import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createAccountService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('accounts')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('number')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('accounts')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },
  }
}

export type AccountService = ReturnType<typeof createAccountService>
