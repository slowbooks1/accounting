import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createFxService(db: Kysely<DB>) {
  return {
    async getRate(companyId: string, fromCurrency: string, toCurrency: string, date: string) {
      return db
        .selectFrom('fx_rates')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('from_currency', '=', fromCurrency)
        .where('to_currency', '=', toCurrency)
        .where('rate_date', '<=', date)
        .orderBy('rate_date', 'desc')
        .executeTakeFirst()
    },

    convert(amount: number, rate: number): number {
      return Math.round(amount * rate * 100) / 100
    },
  }
}

export type FxService = ReturnType<typeof createFxService>
