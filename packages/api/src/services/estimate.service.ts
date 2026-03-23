import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createEstimateService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('estimates')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const estimate = await db
        .selectFrom('estimates')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!estimate) return null

      const lines = await db
        .selectFrom('estimate_lines')
        .selectAll()
        .where('estimate_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...estimate, lines }
    },
  }
}

export type EstimateService = ReturnType<typeof createEstimateService>
